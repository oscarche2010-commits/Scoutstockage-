import React, { useState, useEffect } from 'react';
import { 
  doc, 
  getDoc, 
  setDoc, 
  deleteDoc,
  serverTimestamp 
} from 'firebase/firestore';
import { updateProfile, updateEmail, updatePassword } from 'firebase/auth';
import { db, auth } from '../../lib/firebase';
import { handleFirestoreError } from '../../lib/firestoreUtils';
import { notificationService, NotificationType } from '../../services/notificationService';
import { UserProfile, OperationType, UnitConfig } from '../../types';
import { 
  Settings, 
  Users, 
  Plus, 
  MapPin, 
  Building2, 
  Globe, 
  Save,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  Trash2,
  UserCircle,
  Mail,
  Lock,
  Palette,
  Info,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const DEFAULT_UNITS = [
  { name: "Farfadets", color: "#84cc16" },
  { name: "Louveteaux-Jeannettes", color: "#f97316" },
  { name: "Scouts-Guides", color: "#3b82f6" },
  { name: "Pionniers-Caravelles", color: "#ef4444" },
  { name: "Compagnons", color: "#166534" }
];

const UNIT_COLORS = [
  { value: '#f97316' },
  { value: '#3b82f6' },
  { value: '#10b981' },
  { value: '#ef4444' },
  { value: '#a855f7' },
  { value: '#eab308' },
  { value: '#ec4899' },
  { value: '#06b6d4' },
  { value: '#84cc16' },
  { value: '#166534' },
];

const TERRITORIES = [
  "Île-de-France Nord", "Île-de-France Est", "Île-de-France Ouest", "Île-de-France Sud",
  "Nord", "Pas-de-Calais", "Picardie",
  "Bretagne Ouest", "Bretagne Est", "Pays de la Loire", "Maine-Anjou", "Vendée",
  "Alsace", "Lorraine", "Champagne-Ardenne", "Franche-Comté", "Bourgogne",
  "Aquitaine Nord", "Aquitaine Sud", "Béarn Bigorre", "Toulouse Gascogne",
  "Rhône-Alpes Nord", "Rhône-Alpes Sud", "Auvergne",
  "Provence", "Côte d’Azur", "Alpes",
  "Centre Val de Loire", "Orléanais Berry", "Touraine Poitou",
  "La Réunion", "Martinique", "Guadeloupe", "Guyane"
].sort();

export const SettingsView = () => {
  const [profile, setProfile] = useState<Partial<UserProfile>>({
    role: 'chef',
    groupId: '',
    groupName: '',
    firstName: '',
    lastName: '',
    position: '',
    department: '',
    territory: '',
    location: '',
    memberCount: 0,
    units: DEFAULT_UNITS
  });
  const [groupData, setGroupData] = useState<any>(null);
  const [displayName, setDisplayName] = useState(auth.currentUser?.displayName || '');
  const [email, setEmail] = useState(auth.currentUser?.email || '');
  const [password, setPassword] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newUnitColor, setNewUnitColor] = useState('#f97316');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  useEffect(() => {
    const fetchProfile = async () => {
      if (!auth.currentUser) return;
      setDisplayName(auth.currentUser.displayName || '');
      setEmail(auth.currentUser.email || '');
      try {
        const docRef = doc(db, 'userProfiles', auth.currentUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          const rawUnits = data.units || DEFAULT_UNITS;
          const formattedUnits = rawUnits.map((u: any) => 
            typeof u === 'string' ? { name: u, color: '#64748b' } : u
          ) as UnitConfig[];
          
          setProfile({ 
            id: docSnap.id, 
            ...data,
            units: formattedUnits
          } as UserProfile);

          // Fetch group data if groupId exists
          if (data.groupId) {
            const groupSnap = await getDoc(doc(db, 'groups', data.groupId));
            if (groupSnap.exists()) {
              const gData = groupSnap.data();
              setGroupData({ id: groupSnap.id, ...gData });
              setProfile(prev => ({ 
                ...prev, 
                territory: gData.territory || '',
                department: gData.department || '',
                address: gData.address || gData.location || '',
                memberCount: gData.memberCount || 0,
                units: gData.units || DEFAULT_UNITS
              }));
            }
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `userProfiles/${auth.currentUser.uid}`);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !profile.groupName) return;
    
    setSaving(true);
    setAccountError(null);
    try {
      if (!auth.currentUser) return;

      // 1. Update Auth Profile (DisplayName)
      if (displayName !== auth.currentUser.displayName) {
        await updateProfile(auth.currentUser, { displayName });
      }

      // 2. Update Email if changed
      if (email !== auth.currentUser.email) {
        try {
          await updateEmail(auth.currentUser, email);
        } catch (e: any) {
          if (e.code === 'auth/requires-recent-login') {
            setAccountError("Pour modifier votre email, vous devez vous reconnecter récemment.");
          } else {
            throw e;
          }
        }
      }

      // 3. Update Password if provided
      if (password) {
        try {
          await updatePassword(auth.currentUser, password);
          setPassword('');
        } catch (e: any) {
          if (e.code === 'auth/requires-recent-login') {
            setAccountError("Pour modifier votre mot de passe, vous devez vous reconnecter récemment.");
          } else {
            throw e;
          }
        }
      }

      // 4. Update Firestore Profile
      const profileRef = doc(db, 'userProfiles', auth.currentUser.uid);
      await setDoc(profileRef, {
        displayName: displayName,
        firstName: profile.firstName,
        lastName: profile.lastName,
        position: profile.position,
        email: email,
        groupName: profile.groupName,
        territory: profile.territory,
        department: profile.department,
        location: profile.address,
        address: profile.address,
        memberCount: profile.memberCount,
        updatedAt: serverTimestamp()
      }, { merge: true });

      // 5. Sync Units and Group Info to Group Document (if manager)
      if (profile.role === 'manager' && profile.groupId) {
        const groupRef = doc(db, 'groups', profile.groupId);
        await setDoc(groupRef, {
          name: profile.groupName,
          territory: profile.territory,
          department: profile.department,
          location: profile.address,
          address: profile.address,
          memberCount: profile.memberCount,
          units: profile.units,
          updatedAt: serverTimestamp()
        }, { merge: true });

        await notificationService.notifyManagers(
          profile.groupId,
          'Configuration Mise à jour',
          `${auth.currentUser.displayName} a mis à jour les paramètres du groupe et des unités.`,
          NotificationType.ITEM_UPDATED,
          'settings'
        );
      }
      
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `userProfiles/${auth.currentUser.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateCode = async () => {
    if (!profile.groupId || !profile.groupName || profile.role !== 'manager') return;
    
    if (!window.confirm("Voulez-vous vraiment regénérer le code d'accès ? L'ancien code ne fonctionnera plus pour les nouveaux membres.")) return;

    try {
      const SCOUT_ABBR = ['SCO', 'LOU', 'PIO', 'CAR', 'VEN', 'ROV', 'GUI', 'JEW', 'ECL', 'BAG', 'FAR', 'COM'];
      const DIGITS = '0123456789';
      
      const getRandom = (arr: any[]) => arr[Math.floor(Math.random() * arr.length)];
      
      let newCode = '';
      const currentCode = groupData?.accessCode;

      do {
        const prefix = getRandom(SCOUT_ABBR);
        const randomDigits = Array.from({ length: 2 }, () => getRandom(DIGITS.split(''))).join('');
        newCode = `${prefix}${randomDigits}`;
      } while (newCode === currentCode);

      const groupRef = doc(db, 'groups', profile.groupId);
      await setDoc(groupRef, {
        accessCode: newCode,
        updatedAt: serverTimestamp()
      }, { merge: true });

      setGroupData(prev => prev ? { ...prev, accessCode: newCode } : null);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `groups/${profile.groupId}`);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-10 pb-20">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
           <div className="p-3 bg-orange-500/10 rounded-2xl border border-orange-500/20">
              <Settings className="w-6 h-6 text-orange-500" />
           </div>
           <h1 className="text-4xl font-black text-white tracking-tight">Paramètres {profile.role === 'manager' ? 'du Groupe' : 'du Compte'}</h1>
        </div>
        <p className="text-slate-500 font-medium">Gérez les informations de votre {profile.role === 'manager' ? 'unité' : 'compte'}.</p>
      </header>

      {profile.role === 'manager' && groupData && (
         <div className="bg-orange-500 bg-opacity-10 border border-orange-500/20 p-8 rounded-[40px] flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl">
            <div className="flex-1">
               <div className="flex items-center gap-3 mb-2">
                  <ShieldCheck className="w-5 h-5 text-orange-500" />
                  <h3 className="text-xl font-black text-white uppercase tracking-tight">Code d'accès du groupe</h3>
               </div>
               <p className="text-slate-400 text-sm max-w-md">Transmettez ce code à vos chefs d'unité pour qu'ils puissent accéder à cette banque de matériel.</p>
            </div>
            <div className="access-code-box bg-slate-950 p-6 rounded-3xl border border-slate-800 shadow-inner flex flex-col items-center min-w-[200px] relative group/code">
               <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Code Unique</span>
               <span className="text-4xl font-black text-white tracking-[0.2em]">{groupData.accessCode}</span>
               
               <button 
                  onClick={handleRegenerateCode}
                  className="absolute -top-3 -right-3 p-3 bg-slate-900 border border-slate-800 rounded-xl text-slate-500 hover:text-orange-500 hover:border-orange-500/50 transition-all opacity-0 group-hover/code:opacity-100 shadow-xl"
                  title="Regénérer le code"
               >
                  <RefreshCw className="w-4 h-4" />
               </button>
            </div>
         </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <aside className="space-y-4">
           <div className="bg-brand-card p-6 rounded-[32px] border border-slate-800 space-y-6">
              <div className="flex flex-col items-center text-center space-y-4">
                 <div className="w-20 h-20 bg-slate-900 rounded-full flex items-center justify-center border border-slate-800 shadow-xl overflow-hidden">
                    {auth.currentUser?.photoURL ? (
                       <img src={auth.currentUser.photoURL} alt="Avatar" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                       <div className="text-2xl font-black text-orange-500">{auth.currentUser?.email?.[0].toUpperCase()}</div>
                    )}
                 </div>
                 <div>
                    <h3 className="text-white font-bold tracking-tight">{auth.currentUser?.displayName || 'Responsable'}</h3>
                    <p className="text-xs text-slate-500 font-medium">{auth.currentUser?.email}</p>
                 </div>
              </div>
           </div>
        </aside>

        <form onSubmit={handleSave} className="md:col-span-2 space-y-8">
           <div className="bg-brand-card p-10 rounded-[40px] border border-slate-800 shadow-2xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
                 <Building2 className="w-32 h-32 text-orange-500" />
              </div>
              
              <div className="group-identity space-y-8 relative">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <UserCircle className="w-3 h-3" /> Prénom
                       </label>
                       <input 
                          type="text"
                          value={profile.firstName || ''}
                          onChange={e => setProfile({...profile, firstName: e.target.value})}
                          placeholder="Jean"
                          className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 transition-all outline-none"
                       />
                    </div>

                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <UserCircle className="w-3 h-3" /> Nom
                       </label>
                       <input 
                          type="text"
                          value={profile.lastName || ''}
                          onChange={e => setProfile({...profile, lastName: e.target.value})}
                          placeholder="Dupont"
                          className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 transition-all outline-none"
                       />
                    </div>

                    <div className="space-y-2 md:col-span-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <ShieldCheck className="w-3 h-3" /> Fonction (Optionnel)
                       </label>
                       <input 
                          type="text"
                          value={profile.position || ''}
                          onChange={e => setProfile({...profile, position: e.target.value})}
                          placeholder="Ex: Trésorier, Chef d'unité Caravelles..."
                          className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 transition-all outline-none"
                       />
                    </div>

                    <div className="space-y-2 md:col-span-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <UserCircle className="w-3 h-3" /> Votre Prénom & Nom (Affichage public)
                       </label>
                       <input 
                          type="text"
                          required
                          value={displayName}
                          onChange={e => setDisplayName(e.target.value)}
                          placeholder="Jean Eudes"
                          className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 transition-all outline-none"
                       />
                    </div>

                    <div className="space-y-2 md:col-span-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <Building2 className="w-3 h-3" /> Nom du Groupe {profile.role === 'chef' && <span className="text-orange-500 italic">(Lecture seule)</span>}
                       </label>
                       <input 
                          type="text"
                          required
                          readOnly={profile.role === 'chef'}
                          value={profile.groupName}
                          onChange={e => setProfile({...profile, groupName: e.target.value})}
                          placeholder="Ex: Troupe II Strasbourg"
                          className={`w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white transition-all outline-none ${profile.role === 'chef' ? 'opacity-50 cursor-not-allowed' : 'focus:border-orange-500 focus:ring-1 focus:ring-orange-500'}`}
                       />
                    </div>

                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <Globe className="w-3 h-3" /> Territoire {profile.role === 'chef' && <span className="text-orange-500 italic">(V)</span>}
                       </label>
                       <select 
                          disabled={profile.role === 'chef'}
                          value={profile.territory}
                          onChange={e => setProfile({...profile, territory: e.target.value})}
                          className={`w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white outline-none appearance-none ${profile.role === 'chef' ? 'opacity-50 cursor-not-allowed' : 'focus:border-orange-500'}`}
                       >
                          <option value="">Sélectionner un territoire...</option>
                          {TERRITORIES.map(t => (
                             <option key={t} value={t} className="bg-slate-950">{t}</option>
                          ))}
                       </select>
                    </div>

                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <MapPin className="w-3 h-3" /> Département
                       </label>
                       <input 
                          type="text"
                          readOnly={profile.role === 'chef'}
                          value={profile.department}
                          onChange={e => setProfile({...profile, department: e.target.value})}
                          placeholder="67, 75, etc."
                          className={`w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white outline-none ${profile.role === 'chef' ? 'opacity-50 cursor-not-allowed' : 'focus:border-orange-500'}`}
                       />
                    </div>

                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <MapPin className="w-3 h-3" /> Adresse du Local {profile.role === 'chef' && <span className="text-orange-500 italic">(V)</span>}
                       </label>
                       <input 
                          type="text"
                          readOnly={profile.role === 'chef'}
                          value={profile.address || ''}
                          onChange={e => setProfile({...profile, address: e.target.value})}
                          placeholder="12 rue des Scouts, 75000 Paris"
                          className={`w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 outline-none ${profile.role === 'chef' ? 'opacity-50 cursor-not-allowed' : ''}`}
                       />
                    </div>

                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                          <Users className="w-3 h-3" /> Nombre d'Adhérents {profile.role === 'chef' && <span className="text-orange-500 italic">(V)</span>}
                       </label>
                       <input 
                          type="number"
                          readOnly={profile.role === 'chef'}
                          value={profile.memberCount}
                          onChange={e => setProfile({...profile, memberCount: parseInt(e.target.value) || 0})}
                          className={`w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 outline-none ${profile.role === 'chef' ? 'opacity-50 cursor-not-allowed' : ''}`}
                       />
                    </div>

                    {profile.role === 'manager' && (
                      <div className="unit-management space-y-3 md:col-span-2 pt-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                            <Users className="w-3 h-3" /> Gestion des Unités
                        </label>
                        
                        <div className="bg-slate-950/30 p-4 rounded-3xl border border-slate-800/50 space-y-4">
                            <div className="flex flex-col sm:flex-row items-center gap-3">
                                <div className="flex-1 w-full">
                                    <input 
                                      type="text"
                                      value={newUnit}
                                      onChange={e => setNewUnit(e.target.value)}
                                      placeholder="Nouvelle unité (ex: Louveteaux)"
                                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs font-bold text-white focus:border-orange-500 outline-none"
                                    />
                                </div>
                                <div className="flex items-center gap-2 px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl">
                                    {UNIT_COLORS.slice(0, 5).map(c => (
                                      <button
                                          key={c.value}
                                          type="button"
                                          onClick={() => setNewUnitColor(c.value)}
                                          className={`w-4 h-4 rounded-full border transition-all ${newUnitColor === c.value ? 'scale-125 ring-1 ring-orange-500' : 'border-white/10 opacity-40 hover:opacity-100'}`}
                                          style={{ backgroundColor: c.value }}
                                      />
                                    ))}
                                    <input 
                                      type="color" 
                                      value={newUnitColor}
                                      onChange={e => setNewUnitColor(e.target.value)}
                                      className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer rounded-full overflow-hidden"
                                    />
                                </div>
                                <button 
                                  type="button"
                                  onClick={() => {
                                      if (newUnit.trim() && !profile.units?.find(u => u.name === newUnit.trim())) {
                                        setProfile({...profile, units: [...(profile.units || []), { name: newUnit.trim(), color: newUnitColor }]});
                                        setNewUnit('');
                                      }
                                  }}
                                  className="w-full sm:w-auto h-10 px-6 bg-orange-500 text-white hover:bg-orange-600 rounded-xl transition-all font-black text-[9px] uppercase tracking-widest shadow-lg flex items-center justify-center gap-2"
                                >
                                  <Plus className="w-4 h-4" /> Ajouter
                                </button>
                            </div>
 
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                               {profile.units?.map((u, i) => (
                                 <motion.div 
                                     initial={{ opacity: 0, scale: 0.95 }}
                                     animate={{ opacity: 1, scale: 1 }}
                                     key={u.name} 
                                     className="p-2 bg-slate-900/50 border border-slate-800/50 rounded-lg flex items-center justify-between group"
                                 >
                                     <div className="flex items-center gap-2 overflow-hidden">
                                       <div className="w-3 h-3 rounded-full shrink-0 shadow-inner" style={{ backgroundColor: u.color }} />
                                       <span className="text-[10px] font-bold text-slate-300 truncate">{u.name}</span>
                                     </div>
                                     <button 
                                         type="button"
                                         onClick={() => {
                                           const newUnits = profile.units?.filter(x => x.name !== u.name) || [];
                                           setProfile({...profile, units: newUnits});
                                         }}
                                         className="w-5 h-5 flex items-center justify-center rounded-md text-slate-500 hover:text-red-500 transition-colors"
                                     >
                                         <Trash2 className="w-3 h-3" />
                                     </button>
                                 </motion.div>
                               ))}
                            </div>
                        </div>
                      </div>
                    )}
                 </div>

                   <div className="pt-6 border-t border-slate-800">
                      <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-orange-500 mb-6 flex items-center gap-2">
                         <ShieldCheck className="w-4 h-4" /> Sécurité du Compte
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                         <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                               <Mail className="w-3 h-3" /> Adresse Email
                            </label>
                            <input 
                               type="email"
                               value={email}
                               onChange={e => setEmail(e.target.value)}
                               className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 outline-none"
                            />
                         </div>
                         <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                               <Lock className="w-3 h-3" /> Nouveau Mot de Passe
                            </label>
                            <input 
                               type="password"
                               value={password}
                               onChange={e => setPassword(e.target.value)}
                               placeholder="Laisser vide pour ne pas changer"
                               className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 outline-none"
                            />
                         </div>
                      </div>
                      {accountError && (
                         <p className="mt-4 text-xs font-bold text-red-500 flex items-center gap-2">
                            <Info className="w-3 h-3" /> {accountError}
                         </p>
                      )}
                   </div>

                   <div className="flex items-center justify-between pt-6 border-t border-white/5">
                    <AnimatePresence>
                       {showSuccess && (
                          <motion.div 
                             initial={{ opacity: 0, x: -20 }}
                             animate={{ opacity: 1, x: 0 }}
                             exit={{ opacity: 0, x: -20 }}
                             className="flex items-center gap-2 text-emerald-500 font-bold text-sm"
                          >
                             <CheckCircle2 className="w-4 h-4" />
                             Modifications enregistrées
                          </motion.div>
                       )}
                    </AnimatePresence>
                    
                    <button 
                       type="submit"
                       disabled={saving}
                       className="immersive-button-primary px-10 py-4 flex items-center gap-3 disabled:opacity-50"
                    >
                       {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                       Mettre à jour
                    </button>
                 </div>

                 <div className="pt-12 border-t border-red-900/20">
                    <div className="p-8 bg-red-950/10 border border-red-900/30 rounded-[32px] flex flex-col md:flex-row items-center justify-between gap-6">
                       <div className="flex-1 space-y-2">
                          <h4 className="text-sm font-black text-red-500 uppercase tracking-widest flex items-center gap-2">
                             <Trash2 className="w-4 h-4" /> Zone de danger
                          </h4>
                          <p className="text-xs text-slate-500 font-medium leading-relaxed">
                             La suppression de votre compte est définitive. Toutes vos données personnelles et votre profil seront effacés. 
                             {profile.role === 'manager' && " Si vous êtes le responsable, le groupe ne sera pas supprimé mais vous perdrez tout accès."}
                          </p>
                       </div>
                       <button 
                          type="button"
                          onClick={async () => {
                             if (!window.confirm("Êtes-vous ABSOLUMENT sûr de vouloir supprimer votre compte ? Cette action est irréversible.")) return;
                             if (!window.confirm("CONFIRMATION FINALE : Toutes vos données seront perdues. Continuer ?")) return;
                             
                             setSaving(true);
                             try {
                                if (!auth.currentUser) return;
                                const userId = auth.currentUser.uid;
                                
                                if (profile.groupId) {
                                  await notificationService.notifyManagers(
                                    profile.groupId,
                                    'Compte Supprimé',
                                    `${auth.currentUser?.displayName || 'Un utilisateur'} a supprimé son compte et quitté le groupe.`,
                                    NotificationType.ITEM_DELETED,
                                    'settings'
                                  );
                                }

                                // Delete Firestore Profile
                                await deleteDoc(doc(db, 'userProfiles', userId));
                                
                                // Delete Auth User (might require re-auth)
                                try {
                                   await auth.currentUser.delete();
                                } catch (e: any) {
                                   if (e.code === 'auth/requires-recent-login') {
                                      alert("Pour supprimer votre compte auth, vous devez vous déconnecter et vous reconnecter récemment. Votre profil a été supprimé, vous allez être déconnecté.");
                                   } else {
                                      console.error("Auth deletion failed:", e);
                                   }
                                }
                                
                                await auth.signOut();
                                window.location.reload();
                             } catch (error) {
                                handleFirestoreError(error, OperationType.DELETE, `userProfiles/${auth.currentUser?.uid}`);
                             } finally {
                                setSaving(false);
                             }
                          }}
                          className="px-6 py-3 bg-red-500/10 border border-red-500/30 text-red-500 hover:bg-red-500 hover:text-white rounded-xl transition-all font-black text-[10px] uppercase tracking-widest"
                       >
                          Supprimer mon compte
                       </button>
                    </div>
                 </div>
              </div>
           </div>
        </form>
      </div>
    </div>
  );
};
