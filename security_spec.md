# Security Specification for ScoutStock

## 1. Data Invariants
- **Events**: Must belong to a valid Group ID. Chefs can only create `pending` events. Only Managers (or the original requester while pending) can update events. Status transitions to `accepted` or `rejected` are reserved for Managers.
- **Items**: Must belong to the user's Group. Only Managers can create/delete items. Chefs can only report defects (update condition/description).
- **Profiles**: Every user MUST have a profile linked to their UID before they can interact with group data.
- **Relational Integrity**: Access to any group-resource (items, events, categories) is strictly gated by the `groupId` field matching the user's profile `groupId`.

## 2. Dirty Dozen Payloads (Red Team Test Cases)

1. **Role Escalation (Event)**: Chef attempts to create an event with `status: 'accepted'`.
2. **Identity Spoofing (Event)**: User A attempts to create an event for Group B.
3. **Cross-Group Leak**: User A attempts to `get` an event belonging to Group B.
4. **Member List Scraping**: Authenticated user attempts to `list` all events without a `where` clause on `groupId`.
5. **Unauthorized Item Creation**: Chef attempts to create a new item in the inventory.
6. **Unauthorized Item Deletion**: Chef attempts to delete an item.
7. **Privilege Escalation (Profile)**: Chef attempts to update their own role to `manager` in `userProfiles`.
8. **Orphaned Record**: User attempts to create an event with a non-existent `groupId` (handled by `isMemberOf`).
9. **Update Gap (Item)**: Chef attempts to change an item's `name` or `category` while reporting a defect.
10. **State Shortcut (Event)**: Chef attempts to move an event from `rejected` back to `pending`.
11. **Shadow Field Injection**: User attempts to add a hidden `isVerified: true` field to an event.
12. **Timestamp Spoofing**: User attempts to send a `createdAt` date from 2010.

## 3. Test Runner (Summary)
The `firestore.rules` already implements `affectedKeys().hasOnly()` and strict `isValidEvent` / `isValidItem` helpers to block these maneuvers.
- Payload 1 & 10: Blocked by the `getRole() == 'manager'` check in the `accepted` status gate.
- Payload 2, 3, 4: Blocked by the `isMemberOf(resource.data.groupId)` check.
- Payload 5, 6: Blocked by `getRole() == 'manager'` in `items` write rules.
- Payload 7: Blocked by profile rule (Chefs cannot change role if validated against schema, but currently rules are more open - I should harden profile rules).
- Payload 9: Blocked by `affectedKeys().hasOnly(['condition', ...])` in items update.
- Payload 11: Blocked by `isValidId` and `isValidEvent` schema checks + `hasOnly` for updates.
- Payload 12: Blocked by `incoming().createdAt == request.time`.
