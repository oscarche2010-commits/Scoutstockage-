import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  onSnapshot, 
  orderBy, 
  addDoc, 
  Timestamp, 
  serverTimestamp,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  where
} from 'firebase/firestore';
import { db, auth } from '../../lib/firebase';
import { handleFirestoreError } from '../../lib/firestoreUtils';
import { ScoutEvent, OperationType, EventType, Item, UnitConfig, UserProfile } from '../../types';
import { notificationService, NotificationType } from '../../services/notificationService';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addMonths, 
  subMonths,
  isWithinInterval,
  startOfDay,
  endOfDay
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { 
  Calendar as CalendarIcon, 
  Plus, 
  MapPin, 
  ChevronRight,
  XCircle,
  ChevronLeft,
  Package,
  Trash2,
  Edit3,
  CalendarCheck,
  Download,
  AlertCircle,
  Check,
  Info,
  ShieldCheck,
  UserCircle,
  Wrench
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { aiLogisticService, AILogisticParams } from '../../services/aiLogisticService';
import { Sparkles, Users, Cloud, Sun, Tent, Map as MapIcon, Loader2, AlertTriangle } from 'lucide-react';

const getTypeStyle = (type: EventType) => {
  switch (type) {
    case 'meeting': return 'text-blue-400 border-blue-900/30 bg-blue-950/20';
    case 'outing': return 'text-emerald-400 border-emerald-900/30 bg-emerald-950/20';
    case 'camp': return 'text-orange-400 border-orange-900/30 bg-orange-950/20';
    case 'other': return 'text-slate-400 border-slate-800 bg-slate-900/50';
  }
};

const getTypeBarColor = (type: EventType) => {
  switch (type) {
    case 'meeting': return 'bg-blue-500';
    case 'outing': return 'bg-emerald-500';
    case 'camp': return 'bg-orange-500';
    case 'other': return 'bg-slate-500';
  }
};

const getTypeName = (type: EventType) => {
  switch (type) {
    case 'meeting': return 'Réunion';
    case 'outing': return 'Sortie';
    case 'camp': return 'Camp';
    case 'other': return 'Activité';
  }
};

const DEFAULT_UNITS: UnitConfig[] = [
  { name: "Farfadets", color: "#84cc16" },
  { name: "Louveteaux-Jeannettes", color: "#f97316" },
  { name: "Scouts-Guides", color: "#3b82f6" },
  { name: "Pionniers-Caravelles", color: "#ef4444" },
  { name: "Compagnons", color: "#166534" }
];

export const CalendarView = () => {
  const [events, setEvents] = useState<ScoutEvent[]>([]);
  const [stockItems, setStockItems] = useState<Item[]>([]);
  const [groupMembers, setGroupMembers] = useState<UserProfile[]>([]);
  const [groupName, setGroupName] = useState('ScoutStock');
  const [units, setUnits] = useState<UnitConfig[]>([]);
  const [role, setRole] = useState<'manager' | 'chef'>('chef');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<ScoutEvent | null>(null);
  const [isAiWizardOpen, setIsAiWizardOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    if (!auth.currentUser) return;

    // Fetch User Profile for Group Name, Units and GroupId
    const unsubProfile = onSnapshot(doc(db, 'userProfiles', auth.currentUser.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setGroupName(data.groupName || 'ScoutStock');
        setRole(data.role || 'chef');
        const groupId = data.groupId;
        
        const rawUnits = data.units || [];
        const formattedUnits = rawUnits.map((u: any) => 
          typeof u === 'string' ? { name: u, color: '#64748b' } : u
        ) as UnitConfig[];
        setUnits(formattedUnits);

        if (groupId) {
          // Fetch group units
          const unsubGroup = onSnapshot(doc(db, 'groups', groupId), (groupSnap) => {
            if (groupSnap.exists()) {
              const groupData = groupSnap.data();
              const rawUnits = groupData.units || [];
              if (rawUnits.length > 0) {
                const formattedUnits = rawUnits.map((u: any) => 
                  typeof u === 'string' ? { name: u, color: '#64748b' } : u
                ) as UnitConfig[];
                setUnits(formattedUnits);
              } else {
                setUnits(DEFAULT_UNITS);
              }
            } else {
              setUnits(DEFAULT_UNITS);
            }
          });

          const qEvents = query(
            collection(db, 'events'), 
            where('groupId', '==', groupId),
            orderBy('startDate', 'asc')
          );
          const unsubscribeEvents = onSnapshot(qEvents, (snapshot) => {
            const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScoutEvent));
            setEvents(docs);
          }, (error) => {
            if (auth.currentUser) {
              handleFirestoreError(error, OperationType.LIST, 'events');
            }
          });

          const qItems = query(
            collection(db, 'items'),
            where('groupId', '==', groupId)
          );
          const unsubscribeItems = onSnapshot(qItems, (snapshot) => {
            const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Item));
            setStockItems(docs);
          }, (error) => {
            if (auth.currentUser) {
              handleFirestoreError(error, OperationType.LIST, 'items');
            }
          });

          const qMembers = query(
            collection(db, 'userProfiles'),
            where('groupId', '==', groupId)
          );
          const unsubscribeMembers = onSnapshot(qMembers, (snapshot) => {
            const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as UserProfile));
            setGroupMembers(docs);
          }, (error) => {
            if (auth.currentUser) {
              handleFirestoreError(error, OperationType.LIST, 'userProfiles');
            }
          });

          return () => {
            unsubGroup();
            unsubscribeEvents();
            unsubscribeItems();
            unsubscribeMembers();
          };
        }
      }
    }, (error) => {
      if (auth.currentUser) {
        handleFirestoreError(error, OperationType.GET, `userProfiles/${auth.currentUser?.uid}`);
      }
    });

    return () => {
      unsubProfile();
    };
  }, []);

  const hasMissingMaterial = (event: ScoutEvent) => {
    return event.assignedItemIds?.some(id => {
      const item = stockItems.find(i => i.id === id);
      return item?.condition === 'defective';
    }) || false;
  };

  const renderHeader = () => (
    <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-white tracking-tight italic">Programme d'Activité</h1>
        <p className="text-sm text-slate-500 font-medium">Planification des sorties et événements.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 bg-slate-900/50 border border-slate-800 rounded-2xl px-4 py-2">
          <button onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} className="p-1 hover:text-orange-500 transition-colors">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[10px] font-black uppercase tracking-[0.2em] min-w-[140px] text-center text-white">
            {format(currentMonth, 'MMMM yyyy', { locale: fr })}
          </span>
          <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="p-1 hover:text-orange-500 transition-colors">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        
        <button 
          onClick={() => setIsAiWizardOpen(true)}
          className="h-12 px-5 rounded-2xl bg-slate-800 text-orange-400 border border-slate-700 text-[9px] font-black uppercase tracking-widest hover:bg-slate-700 transition-all flex items-center gap-2 shadow-xl shadow-black/20"
        >
          <Sparkles className="w-4 h-4" />
          Assistant IA
        </button>

        <button
          onClick={() => {
            setSelectedEvent(null);
            setIsModalOpen(true);
          }}
          className="new-event-btn immersive-button-primary flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span className="hidden sm:inline">{role === 'manager' ? 'Nouvelle Activité' : 'Demander une Activité'}</span>
        </button>
      </div>
    </header>
  );

  const renderTimeline = () => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });
    const days = eachDayOfInterval({ start: startDate, end: endDate });

    return (
      <div className="calendar-grid bg-brand-card/50 border border-slate-800 rounded-[32px] overflow-hidden shadow-2xl">
        <div className="grid grid-cols-7 border-b border-slate-800">
          {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(d => (
            <div key={d} className="py-4 text-center text-[10px] font-black uppercase tracking-[0.2em] text-slate-600">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 relative">
          {days.map((day, i) => {
            const dayStart = startOfDay(day);
            const dayEnd = endOfDay(day);
            const isToday = isSameDay(day, new Date());
            const isCurrentMonth = isSameMonth(day, currentMonth);

            return (
              <div 
                key={day.toString()} 
                className={`
                  min-h-[120px] p-2 border-r border-b border-slate-800/30 relative
                  ${!isCurrentMonth ? 'opacity-20' : ''}
                  ${isToday ? 'bg-orange-500/5' : ''}
                `}
              >
                <span className={`text-[11px] font-black tabular-nums transition-colors ${isToday ? 'text-orange-500' : 'text-slate-500'}`}>
                  {format(day, 'd')}
                </span>
                
                <div className="mt-2 space-y-1.5 relative z-10">
                  {events
                    .filter(e => {
                      const start = startOfDay(e.startDate.toDate());
                      const end = endOfDay(e.endDate.toDate());
                      return isWithinInterval(day, { start, end });
                    })
                    .filter(e => e.status === 'accepted' || (e.status === 'pending' && role === 'manager') || (e.status === 'pending' && e.requestedBy === auth.currentUser?.uid))
                    .map(e => {
                      const missing = hasMissingMaterial(e);
                      return (
                        <button
                          key={e.id}
                          onClick={() => {
                            setSelectedEvent(e);
                            setIsModalOpen(true);
                          }}
                          className={`
                            w-full h-2 rounded-full cursor-pointer hover:scale-110 transition-transform shadow-sm relative overflow-hidden
                            ${e.status === 'pending' ? 'animate-pulse ring-1 ring-amber-500/50' : ''}
                            ${missing ? 'ring-2 ring-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]' : ''}
                          `}
                          style={{ backgroundColor: units.find(u => u.name === e.unit)?.color || '#64748b' }}
                          title={`${e.title} (${getTypeName(e.type)})${missing ? ' - MATÉRIEL MANQUANT' : ''}`}
                        >
                          {e.status === 'pending' && (
                            <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_2px,rgba(0,0,0,0.1)_2px,rgba(0,0,0,0.1)_4px)]" />
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderSideList = () => (
    <div className="space-y-4">
      <h3 className="text-sm font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
        <CalendarCheck className="w-4 h-4 text-orange-500" />
        Journal d'Activités
      </h3>
      <div className="space-y-3">
        {events.length === 0 ? (
          <div className="py-12 text-center bg-slate-900/30 rounded-3xl border-2 border-dashed border-slate-800">
            <CalendarIcon className="w-8 h-8 text-slate-700 mx-auto mb-3" />
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Aucun plan opérationnel</p>
          </div>
        ) : (
          events
            .filter(e => e.status === 'accepted' || (e.status === 'pending' && role === 'manager') || (e.status === 'pending' && e.requestedBy === auth.currentUser?.uid))
            .map(event => {
              const missing = hasMissingMaterial(event);
              return (
                <motion.div
                  key={event.id}
                  onClick={() => {
                    setSelectedEvent(event);
                    setIsModalOpen(true);
                  }}
                  className={`immersive-card p-4 flex items-center gap-4 cursor-pointer transition-all group relative overflow-hidden ${
                    event.status === 'pending' ? 'border-amber-500/30 bg-amber-500/5' : 
                    missing ? 'border-red-500/50 bg-red-500/5' : 'hover:border-orange-500/30 hover:bg-orange-500/5'
                  }`}
                >
                  {event.status === 'pending' && (
                     <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_10px,rgba(245,158,11,0.03)_10px,rgba(245,158,11,0.03)_20px)] pointer-events-none" />
                  )}
                  {missing && (
                    <div className="absolute top-0 right-0 px-2 py-1 bg-red-500 text-white text-[7px] font-black uppercase tracking-tighter rounded-bl-lg z-20">
                      Matériel Manquant
                    </div>
                  )}
                <div className="w-2 h-10 rounded-full relative z-10" style={{ backgroundColor: units.find(u => u.name === event.unit)?.color || '#64748b' }} />
                <div className="flex-1 min-w-0 relative z-10">
                  <div className="flex items-center gap-2 truncate">
                    <h4 className="text-sm font-bold text-white group-hover:text-orange-500 transition-colors">
                      {event.title}
                    </h4>
                    {event.status === 'pending' && (
                      <span className="text-[8px] font-black uppercase px-2 py-0.5 bg-amber-500 text-slate-950 rounded-full">EN ATTENTE</span>
                    )}
                  </div>
                <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500 mt-1 uppercase tracking-tight">
                  <span className="flex items-center gap-1">
                    <CalendarIcon className="w-3 h-3 text-orange-500" />
                    {format(event.startDate.toDate(), 'dd/MM')}
                    {isSameDay(event.startDate.toDate(), event.endDate.toDate()) ? '' : ` - ${format(event.endDate.toDate(), 'dd/MM')}`}
                  </span>
                  {event.type === 'camp' && (
                    <span className="text-orange-400 bg-orange-950/20 px-1.5 rounded">CAMP</span>
                  )}
                </div>
              </div>
                <ChevronRight className="w-4 h-4 text-slate-700 group-hover:text-orange-500 transition-colors" />
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-12">
      {renderHeader()}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 flex flex-col gap-8">
          <div className="hidden md:block">
            {renderTimeline()}
          </div>
          <div className="md:hidden">
            {renderSideList()}
          </div>
        </div>
        <div className="hidden lg:block lg:col-span-4 sticky top-8">
          {renderSideList()}
        </div>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <EventModal 
            isOpen={isModalOpen} 
            onClose={() => {
              setIsModalOpen(false);
              setSelectedEvent(null);
            }} 
            event={selectedEvent}
            stockItems={stockItems}
            groupMembers={groupMembers}
            groupName={groupName}
            units={units}
            allEvents={events}
            role={role}
          />
        )}
        {isAiWizardOpen && (
          <AIEventWizard 
             onClose={() => setIsAiWizardOpen(false)}
             groupId={stockItems[0]?.groupId || ''} // Using stockItems to get groupId
             units={units}
             stockItems={stockItems}
             onSuccess={() => {
               setIsAiWizardOpen(false);
             }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

const AIEventWizard = ({ onClose, groupId, units, stockItems, onSuccess }: { 
  onClose: () => void, 
  groupId: string, 
  units: UnitConfig[], 
  stockItems: Item[],
  onSuccess: () => void
}) => {
  const [step, setStep] = useState(1);
  const [params, setParams] = useState<AILogisticParams>({
    weather: 'Ensoleillé',
    numYouthGirls: 0,
    numYouthBoys: 0,
    numLeaders: 2,
    startDate: new Date(),
    endDate: new Date(Date.now() + 86400000 * 2), // 2 days ahead
    location: ''
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [selectedUnit, setSelectedUnit] = useState(units[0]?.name || '');

  // Find real groupId from profile if not provided
  const [realGroupId, setRealGroupId] = useState(groupId);
  useEffect(() => {
    if (!realGroupId && auth.currentUser) {
      getDoc(doc(db, 'userProfiles', auth.currentUser.uid)).then(snap => {
        if (snap.exists()) setRealGroupId(snap.data().groupId);
      });
    }
  }, [realGroupId]);

  const generateAIProposal = async () => {
    if (!params.location) {
      alert("Précisez le lieu (ex: Camping, Dur, Local...)");
      return;
    }
    setAiLoading(true);
    try {
      const result = await aiLogisticService.generateMaterialList(params, stockItems);
      setAiResult(result);
      setStep(3);
    } catch (err) {
      alert("Erreur lors de la génération IA. Vérifiez votre connexion.");
    } finally {
      setAiLoading(false);
    }
  };

  const createEventFromAi = async () => {
    if (!eventTitle) {
      alert("Donnez un titre à l'événement !");
      return;
    }
    if (!realGroupId) {
       alert("Erreur: Groupe ID introuvable.");
       return;
    }
    setAiLoading(true);
    try {
      await addDoc(collection(db, 'events'), {
        title: eventTitle,
        type: 'camp',
        startDate: Timestamp.fromDate(params.startDate),
        endDate: Timestamp.fromDate(params.endDate),
        location: params.location,
        unit: selectedUnit,
        groupId: realGroupId,
        requestedBy: auth.currentUser?.uid,
        status: 'pending',
        assignedItemIds: aiResult.recommendations.map((r: any) => r.itemId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      onSuccess();
    } catch (err) {
      console.error(err);
      alert("Erreur lors de la création de l'événement.");
    } finally {
      setAiLoading(false);
    }
  };

  const stepVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-xl">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-brand-card border border-slate-800 rounded-[44px] w-full max-w-xl overflow-hidden shadow-2xl relative"
      >
        <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-orange-500 to-amber-500"></div>
        
        <div className="p-6 md:p-10">
          <div className="flex justify-between items-center mb-8">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 bg-orange-500/10 rounded-2xl flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-orange-500" />
              </div>
              <div>
                <h2 className="text-lg font-black text-white uppercase tracking-tight">Assistant Logistique</h2>
                <div className="flex items-center gap-1.5 mt-1.5">
                   {[1, 2, 3].map((s) => (
                     <div key={s} className="flex items-center gap-1.5">
                       <div className={`h-1.5 w-6 rounded-full transition-all duration-500 ${step >= s ? 'bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.4)]' : 'bg-slate-800'}`} />
                       {s < 3 && <div className="w-1 h-1 rounded-full bg-slate-800" />}
                     </div>
                   ))}
                </div>
              </div>
            </div>
            <button onClick={onClose} className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-xl transition-all">
              <XCircle className="w-7 h-7" />
            </button>
          </div>

          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div 
                key="step1"
                variants={stepVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-8"
              >
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                     <div className="space-y-3 p-4 bg-slate-900/40 rounded-[24px] border border-slate-800/50">
                        <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.3em] px-1 flex items-center gap-2">
                          <CalendarIcon className="w-3 h-3 text-orange-500" /> Départ
                        </label>
                        <input 
                          type="date" 
                          className="w-full bg-transparent text-white font-bold outline-none h-10 px-1" 
                          value={format(params.startDate, 'yyyy-MM-dd')} 
                          onChange={e => setParams({...params, startDate: new Date(e.target.value)})} 
                        />
                     </div>
                     <div className="space-y-3 p-4 bg-slate-900/40 rounded-[24px] border border-slate-800/50">
                        <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.3em] px-1 flex items-center gap-2">
                          <CalendarIcon className="w-3 h-3 text-orange-500" /> Retour
                        </label>
                        <input 
                          type="date" 
                          className="w-full bg-transparent text-white font-bold outline-none h-10 px-1" 
                          value={format(params.endDate, 'yyyy-MM-dd')} 
                          onChange={e => setParams({...params, endDate: new Date(e.target.value)})} 
                        />
                     </div>
                  </div>
                  <div className="space-y-3 p-6 bg-slate-900/40 rounded-[32px] border border-slate-800/50 group focus-within:border-orange-500/50 transition-all">
                    <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.3em] px-1 flex items-center gap-2">
                      <MapPin className="w-3 h-3 text-orange-500" /> Lieu & Type d'habitat
                    </label>
                    <input 
                      type="text" 
                      className="w-full bg-transparent text-lg font-bold text-white outline-none placeholder:text-slate-700" 
                      placeholder="Ex: Camping de l'Abbaye, Normandie..." 
                      value={params.location} 
                      onChange={e => setParams({...params, location: e.target.value})} 
                    />
                    <p className="text-[9px] text-slate-600 italic mt-2 border-t border-slate-800/50 pt-2 flex items-center gap-2">
                      <Sparkles className="w-2 h-2" /> 
                      L'IA détectera le type d'équipement requis selon le lieu.
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setStep(2)}
                  disabled={!params.location}
                  className="w-full h-16 bg-white text-slate-950 font-black uppercase tracking-[0.2em] rounded-3xl hover:bg-orange-500 hover:text-white transition-all shadow-xl shadow-white/5 disabled:opacity-20 disabled:grayscale"
                >
                  Suivant : Effectifs
                </button>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div 
                key="step2"
                variants={stepVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-8"
              >
                <div className="grid grid-cols-3 gap-4">
                  {[
                    { label: 'Filles', key: 'numYouthGirls' },
                    { label: 'Garçons', key: 'numYouthBoys' },
                    { label: 'Chefs', key: 'numLeaders' }
                  ].map((p) => (
                    <div key={p.key} className="space-y-3 text-center p-6 bg-slate-900/40 rounded-[32px] border border-slate-800/50 group hover:border-orange-500/30 transition-all">
                      <label className="text-[9px] font-black uppercase text-slate-500 tracking-widest block">{p.label}</label>
                      <input 
                        type="number" 
                        className="w-full bg-transparent text-3xl font-black text-center text-white outline-none" 
                        value={(params as any)[p.key]} 
                        onChange={e => setParams({...params, [p.key]: parseInt(e.target.value) || 0})} 
                      />
                    </div>
                  ))}
                </div>
                <div className="space-y-3 p-6 bg-slate-900/40 rounded-[32px] border border-slate-800/50 focus-within:border-orange-500/30 transition-all">
                  <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.3em] px-1 flex items-center gap-2">
                    <Cloud className="w-3 h-3 text-orange-500" /> Météo estimée
                  </label>
                  <input type="text" className="w-full bg-transparent text-white font-bold outline-none placeholder:text-slate-700" placeholder="Pluie, grand soleil, froid..." value={params.weather} onChange={e => setParams({...params, weather: e.target.value})} />
                </div>
                <div className="flex gap-4">
                  <button onClick={() => setStep(1)} className="flex-1 h-16 bg-slate-900/50 text-slate-400 font-black uppercase tracking-[0.2em] rounded-3xl border border-slate-800 hover:bg-slate-800 transition-all">Retour</button>
                  <button onClick={generateAIProposal} disabled={aiLoading} className="flex-[2] h-16 bg-orange-600 text-white font-black uppercase tracking-[0.2em] rounded-3xl shadow-2xl shadow-orange-950/40 flex items-center justify-center gap-3 disabled:grayscale disabled:opacity-50">
                    {aiLoading ? <Loader2 className="w-6 h-6 animate-spin"/> : <Sparkles className="w-6 h-6"/>}
                    Analyser le stock
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && aiResult && (
              <motion.div 
                key="step3"
                variants={stepVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div className="max-h-[45vh] overflow-y-auto pr-2 custom-scrollbar space-y-6">
                  {aiResult.shortages.length > 0 && (
                    <div className="bg-red-500/5 border border-red-500/20 p-6 rounded-[32px] space-y-4">
                      <div className="flex items-center gap-3 text-red-500">
                        <AlertTriangle className="w-5 h-5 shrink-0" />
                        <p className="text-[10px] font-black uppercase tracking-[0.2em]">Pénuries détectées</p>
                      </div>
                      <div className="space-y-2">
                        {aiResult.shortages.map((s: any, i: number) => (
                          <div key={i} className="flex gap-3 bg-red-950/20 p-4 rounded-2xl border border-red-900/20">
                             <div className="w-6 h-6 rounded-lg bg-red-500/20 flex items-center justify-center text-red-500 font-black text-[10px]">!</div>
                             <p className="text-[10px] text-red-100/70 leading-relaxed italic"><strong className="text-red-400">{s.category}</strong> : {s.reason}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <div className="bg-slate-950/60 p-6 rounded-[32px] border border-slate-900">
                    <h5 className="text-[9px] font-black text-orange-500 uppercase tracking-[0.3em] mb-3 flex items-center gap-2">
                      <Info className="w-3 h-3" /> Note IA
                    </h5>
                    <p className="text-slate-400 text-[11px] leading-relaxed italic">"{aiResult.summary}"</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                     {aiResult.recommendations.map((rec: any, i: number) => {
                       const item = stockItems.find(it => it.id === rec.itemId);
                       if (!item) return null;
                       return (
                         <div key={i} className="p-4 rounded-[28px] bg-slate-900/30 border border-slate-800/60 flex items-center gap-4 group hover:border-orange-500/50 transition-all">
                           <div className="w-10 h-10 bg-orange-500/10 rounded-xl flex items-center justify-center text-orange-500 font-black text-xs shrink-0">
                             {rec.quantity}x
                           </div>
                           <div className="flex-1 min-w-0">
                             <p className="text-[11px] font-black text-white uppercase tracking-tight truncate">{item.name}</p>
                             <p className="text-[8px] text-slate-500 uppercase italic mt-0.5 line-clamp-1">{rec.reason}</p>
                           </div>
                         </div>
                       );
                     })}
                  </div>

                  <div className="space-y-4 pt-4 border-t border-slate-800/50">
                    <div className="space-y-2.5">
                      <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.3em] px-2">Titre de l'Activité</label>
                      <input type="text" className="w-full bg-slate-900/50 border border-slate-800/80 rounded-2xl h-14 px-6 text-white font-bold outline-none focus:border-orange-500/40 transition-all shadow-inner" placeholder="Ex: Camp d'Hiver..." value={eventTitle} onChange={e => setEventTitle(e.target.value)} />
                    </div>
                    <div className="space-y-2.5">
                      <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.3em] px-2">Unité organisatrice</label>
                      <select className="w-full bg-slate-900/50 border border-slate-800/80 rounded-2xl h-14 px-6 text-white font-bold outline-none appearance-none cursor-pointer focus:border-orange-500/40 transition-all" value={selectedUnit} onChange={e => setSelectedUnit(e.target.value)}>
                        {units.map(u => <option key={u.name} value={u.name}>{u.name}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button onClick={() => setStep(2)} className="flex-1 h-16 bg-slate-900 text-slate-500 font-black uppercase tracking-[0.2em] rounded-3xl border border-slate-800 hover:bg-slate-800 transition-all">Ajuster</button>
                  <button onClick={createEventFromAi} disabled={aiLoading} className="flex-[2] h-16 bg-emerald-600 text-white rounded-3xl font-black uppercase tracking-[0.2em] shadow-xl shadow-emerald-950/40 flex items-center justify-center gap-3 active:scale-95 transition-transform">
                    {aiLoading ? <Loader2 className="w-6 h-6 animate-spin"/> : <CalendarCheck className="w-6 h-6"/>}
                    Finaliser & Créer
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  event?: ScoutEvent | null;
  stockItems: Item[];
  groupMembers: UserProfile[];
  groupName: string;
  units: UnitConfig[];
  allEvents: ScoutEvent[];
  role: 'manager' | 'chef';
}

interface DatePickerProps {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  minDate?: Date;
}

const DatePicker = ({ label, value, onChange, minDate }: DatePickerProps) => {
  const [viewMonth, setViewMonth] = useState(value);
  const [showCalendar, setShowCalendar] = useState(false);

  const monthStart = startOfMonth(viewMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const calendarDays = eachDayOfInterval({ start: startDate, end: endDate });

  return (
    <div className="space-y-2 relative">
      <label className="block text-[10px] uppercase tracking-widest font-bold text-slate-500">{label}</label>
      <button
        type="button"
        onClick={() => setShowCalendar(!showCalendar)}
        className="immersive-input w-full h-12 flex items-center justify-between px-4 text-sm font-bold text-white hover:border-orange-500/50 transition-all"
      >
        <div className="flex items-center gap-3">
          <CalendarIcon className="w-4 h-4 text-orange-500" />
          {format(value, 'dd MMMM yyyy', { locale: fr })}
        </div>
        <ChevronRight className={`w-4 h-4 text-slate-600 transition-transform ${showCalendar ? 'rotate-90' : ''}`} />
      </button>

      <AnimatePresence>
        {showCalendar && (
          <>
            <div className="fixed inset-0 z-[60]" onClick={() => setShowCalendar(false)} />
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute left-0 right-0 top-full mt-2 z-[70] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-4 overflow-hidden"
            >
              <div className="flex items-center justify-between mb-4 px-2">
                <button 
                  type="button" 
                  onClick={() => setViewMonth(subMonths(viewMonth, 1))}
                  className="p-1 hover:text-orange-500 text-slate-500"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="text-[10px] font-black uppercase tracking-widest text-white">
                  {format(viewMonth, 'MMMM yyyy', { locale: fr })}
                </div>
                <button 
                  type="button" 
                  onClick={() => setViewMonth(addMonths(viewMonth, 1))}
                  className="p-1 hover:text-orange-500 text-slate-500"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 mb-2">
                {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                  <div key={i} className="text-center text-[9px] font-black text-slate-700">{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((day, i) => {
                  const isSelected = isSameDay(day, value);
                  const isCurrentMonth = isSameMonth(day, viewMonth);
                  const isDayDisabled = minDate && day < startOfDay(minDate);

                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={isDayDisabled}
                      onClick={() => {
                        onChange(day);
                        setShowCalendar(false);
                      }}
                      className={`
                        aspect-square rounded-xl text-[11px] font-bold transition-all flex items-center justify-center
                        ${isSelected ? 'bg-orange-600 text-white shadow-lg shadow-orange-950/40 scale-110' : ''}
                        ${!isSelected && isCurrentMonth ? 'text-slate-300 hover:bg-slate-800 hover:text-orange-500' : 'text-slate-700'}
                        ${!isCurrentMonth ? 'opacity-30' : ''}
                        ${isDayDisabled ? 'cursor-not-allowed opacity-10' : ''}
                      `}
                    >
                      {format(day, 'd')}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

const EventModal = ({ event, isOpen, onClose, stockItems, groupMembers, groupName, units, allEvents, role }: EventModalProps) => {
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    startDate: new Date(),
    endDate: new Date(),
    type: 'meeting' as EventType,
    unit: '',
    location: '',
    assignedItemIds: [] as string[],
    contactIds: [] as string[],
    status: 'pending' as 'pending' | 'accepted' | 'rejected'
  });
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'info' | 'material' | 'ai'>('info');
  const [aiParams, setAiParams] = useState<AILogisticParams>({
    weather: 'Ensoleillé',
    numYouthGirls: 0,
    numYouthBoys: 0,
    numLeaders: 2,
    startDate: event?.startDate.toDate() || new Date(),
    endDate: event?.endDate.toDate() || new Date(Date.now() + 86400000 * 2),
    location: event?.location || ''
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{
    recommendations: any[];
    summary: string;
    shortages: any[];
  } | null>(null);

  const canEdit = !event || 
                (role === 'manager') || 
                (role === 'chef' && event.status === 'pending' && event.requestedBy === auth.currentUser?.uid);

  const getUnavailableItemReasons = () => {
    const start = startOfDay(formData.startDate).getTime();
    const end = endOfDay(formData.endDate).getTime();

    const reasons = new Map<string, 'maintenance' | 'reserved'>();

    // Step 1: Mark items in maintenance
    stockItems.forEach(item => {
      if (item.condition === 'defective') {
        reasons.set(item.id, 'maintenance');
      }
    });

    // Step 2: Mark items reserved in overlapping accepted events
    allEvents.forEach(e => {
      if (event && e.id === event.id) return;
      if (e.status !== 'accepted') return;

      const eStart = startOfDay(e.startDate.toDate()).getTime();
      const eEnd = endOfDay(e.endDate.toDate()).getTime();

      const overlaps = (start <= eEnd && end >= eStart);
      if (overlaps) {
        e.assignedItemIds?.forEach(id => {
          // Maintenance takes priority in reason if both exist (though unlikely)
          if (!reasons.has(id)) {
            reasons.set(id, 'reserved');
          }
        });
      }
    });
    return reasons;
  };

  const unavailableReasons = getUnavailableItemReasons();

  const generateEventMaterialList = () => {
    if (!event) return;
    const doc = new jsPDF();
    
    // Header
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(0, 0, 210, 40, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('FEUILLE DE ROUTE', 14, 25);
    
    doc.setTextColor(249, 115, 22); // orange-500
    doc.setFontSize(10);
    doc.text(groupName.toUpperCase(), 14, 32);

    // Event Details Section
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(14);
    doc.text(event.title, 14, 55);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Unité: ${event.unit}`, 14, 62);
    doc.text(`Dates: Du ${format(event.startDate.toDate(), 'dd/MM/yyyy')} au ${format(event.endDate.toDate(), 'dd/MM/yyyy')}`, 14, 67);
    doc.text(`Type: ${event.type.toUpperCase()}`, 14, 72);
    
    const assignedContacts = groupMembers.filter(m => event.contactIds?.includes(m.id));
    if (assignedContacts.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.text('CONTACTS:', 14, 79);
      doc.setFont('helvetica', 'normal');
      doc.text(assignedContacts.map(m => {
        const details = [
          m.firstName && m.lastName ? `${m.firstName} ${m.lastName}` : m.displayName,
          m.position ? m.position : (m.role === 'manager' ? 'Responsable' : 'Chef')
        ];
        return details.join(' - ');
      }).join(', '), 14, 84);
    }

    const startOffset = assignedContacts.length > 0 ? 10 : 0;

    if (event.location) {
      doc.setFont('helvetica', 'bold');
      doc.text('LIEU / ADRESSE:', 14, 82 + startOffset);
      doc.setFont('helvetica', 'normal');
      doc.text(event.location, 14, 87 + startOffset);
    }

    if (event.description) {
      doc.setFont('helvetica', 'bold');
      doc.text('DESCRIPTION:', 14, 97 + startOffset);
      doc.setFont('helvetica', 'normal');
      const splitDesc = doc.splitTextToSize(event.description, 180);
      doc.text(splitDesc, 14, 102 + startOffset);
    }

    // Material Table
    const startY = (event.description ? 120 : 100) + startOffset;
    doc.setFont('helvetica', 'bold');
    doc.text('LISTE DU MATÉRIEL ASSIGNÉ', 14, startY);

    const assignedItems = stockItems.filter(i => event.assignedItemIds?.includes(i.id));
    const tableData = assignedItems.map(i => [
      i.id.toUpperCase().substring(0, 8),
      i.name,
      i.category,
      i.condition === 'good' ? 'OK' : 'ATTENTION'
    ]);
    
    autoTable(doc, {
      startY: startY + 5,
      head: [['Réf', 'Matériel', 'Catégorie', 'Vérification']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [234, 88, 12] }
    });

    doc.save(`feuille-route-${event.title.toLowerCase().replace(/\s+/g, '-')}.pdf`);
  };

  useEffect(() => {
    if (event) {
      setFormData({
        title: event.title,
        description: event.description || '',
        startDate: event.startDate.toDate(),
        endDate: event.endDate.toDate(),
        type: event.type,
        unit: event.unit || '',
        location: event.location || '',
        assignedItemIds: event.assignedItemIds || [],
        contactIds: event.contactIds || [],
        status: event.status
      });
    } else {
      setFormData({
        title: '',
        description: '',
        startDate: new Date(),
        endDate: new Date(),
        type: 'meeting',
        unit: units[0]?.name || '',
        location: '',
        assignedItemIds: [],
        contactIds: [],
        status: role === 'manager' ? 'accepted' : 'pending'
      });
    }
  }, [event, units, role]);

  const handleApprove = async () => {
    if (!event || role !== 'manager' || !auth.currentUser) return;
    setLoading(true);
    try {
      await updateDoc(doc(db, 'events', event.id), {
        status: 'accepted',
        updatedAt: serverTimestamp()
      });

      // Notify the requester
      if (event.requestedBy) {
        const profileSnap = await getDoc(doc(db, 'userProfiles', auth.currentUser.uid));
        const groupId = profileSnap.data()?.groupId;

        await notificationService.send({
          userId: event.requestedBy,
          groupId: groupId || '',
          title: 'Événement Approuvé',
          message: `Votre demande pour "${event.title}" a été acceptée par le responsable.`,
          type: NotificationType.EVENT_ACCEPTED,
          link: 'calendar'
        });
      }

      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `events/${event.id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!event || role !== 'manager' || !auth.currentUser) return;
    setLoading(true);
    try {
      await updateDoc(doc(db, 'events', event.id), {
        status: 'rejected',
        updatedAt: serverTimestamp()
      });

      // Notify the requester
      if (event.requestedBy) {
        const profileSnap = await getDoc(doc(db, 'userProfiles', auth.currentUser.uid));
        const groupId = profileSnap.data()?.groupId;
        
        await notificationService.send({
          userId: event.requestedBy,
          groupId: groupId || '',
          title: 'Événement Refusé',
          message: `Votre demande pour "${event.title}" a été refusée par le responsable.`,
          type: NotificationType.EVENT_REJECTED,
          link: 'calendar'
        });
      }

      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `events/${event.id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.unit) {
       alert("Veuillez sélectionner une unité responsable.");
       return;
    }
    setLoading(true);
    try {
      if (!auth.currentUser) return;
      
      const profileSnap = await getDoc(doc(db, 'userProfiles', auth.currentUser.uid));
      const profileData = profileSnap.data();
      const groupId = profileData?.groupId;
      
      const data = {
        title: formData.title,
        description: formData.description,
        type: formData.type,
        unit: formData.unit,
        location: formData.location,
        startDate: Timestamp.fromDate(startOfDay(formData.startDate)),
        endDate: Timestamp.fromDate(endOfDay(formData.endDate)),
        assignedItemIds: formData.assignedItemIds,
        contactIds: formData.contactIds,
        groupId: groupId || auth.currentUser.uid,
        status: event ? formData.status : (role === 'manager' ? 'accepted' : 'pending'),
        requestedBy: event ? (event.requestedBy || auth.currentUser.uid) : auth.currentUser.uid
      };

      if (event) {
        await updateDoc(doc(db, 'events', event.id), {
          ...data,
          updatedAt: serverTimestamp()
        });

        // Notify the requester if a manager modified their request
        if (role === 'manager' && event.requestedBy && event.requestedBy !== auth.currentUser.uid) {
          await notificationService.send({
            userId: event.requestedBy,
            groupId: groupId || '',
            title: 'Événement Modifié',
            message: `Le responsable matériel a mis à jour les détails de "${formData.title}".`,
            type: NotificationType.ITEM_UPDATED,
            link: 'calendar'
          });
        }
        
        // Notify managers about the update
        await notificationService.notifyManagers(
          groupId || '',
          'Événement Mis à jour',
          `${auth.currentUser?.displayName} a modifié l'événement "${formData.title}".`,
          NotificationType.ITEM_UPDATED,
          'calendar'
        );
      } else {
        const newEventRef = await addDoc(collection(db, 'events'), {
          ...data,
          createdAt: serverTimestamp()
        });

        if (role === 'chef') {
          await notificationService.notifyManagers(
            groupId || '',
            'Nouvelle Demande',
            `${auth.currentUser?.displayName} demande la validation de "${formData.title}".`,
            NotificationType.EVENT_REQUESTED,
            'calendar'
          );
        } else {
          await notificationService.notifyManagers(
            groupId || '',
            'Activite créée',
            `${auth.currentUser?.displayName} a planifié "${formData.title}".`,
            NotificationType.ITEM_ADDED,
            'calendar'
          );
        }
      }
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'events');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!event || !canEdit || !window.confirm("Supprimer définitivement cet événement ?")) return;
    
    setLoading(true);
    try {
      const eventTitle = event.title;
      const profileSnap = await getDoc(doc(db, 'userProfiles', auth.currentUser!.uid));
      const groupId = profileSnap.data()?.groupId;

      await deleteDoc(doc(db, 'events', event.id));
      
      await notificationService.notifyManagers(
        groupId || '',
        'Événement Supprimé',
        `${auth.currentUser?.displayName} a supprimé "${eventTitle}".`,
        NotificationType.EVENT_DELETED,
        'calendar'
      );

      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `events/${event.id}`);
    } finally {
      setLoading(false);
    }
  };

  const toggleMaterial = (itemId: string) => {
    setFormData(prev => ({
      ...prev,
      assignedItemIds: prev.assignedItemIds.includes(itemId)
        ? prev.assignedItemIds.filter(id => id !== itemId)
        : [...prev.assignedItemIds, itemId]
    }));
  };

  const memberDisplayName = (m: UserProfile) => {
    if (m.firstName && m.lastName) return `${m.firstName} ${m.lastName}`;
    return m.displayName;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.div
          key="backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-950/80 backdrop-blur-xl"
        />
        
        <motion.div
          key="modal"
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-brand-card rounded-[44px] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.6)] w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col md:flex-row relative border border-slate-800"
        >
          <button 
            onClick={onClose}
            className="absolute top-8 right-8 p-3 hover:bg-slate-800 text-slate-500 hover:text-white rounded-2xl transition-all z-20 group"
          >
            <XCircle className="w-8 h-8 transition-transform group-hover:rotate-90 text-slate-600 group-hover:text-white" />
          </button>

        {/* Left Side: Navigation & Summary */}
        <div className="w-full md:w-80 bg-slate-950/40 p-8 flex flex-col border-r border-slate-800/80">
          <div className="text-center mb-10 mt-4">
            <div className={`w-20 h-20 rounded-[28px] mx-auto mb-6 flex items-center justify-center border border-white/5 shadow-2xl ${
              formData.type === 'camp' ? 'bg-orange-600 shadow-orange-900/20' : 
              formData.type === 'outing' ? 'bg-emerald-600 shadow-emerald-900/20' : 
              'bg-blue-600 shadow-blue-900/20'
            }`}>
              <CalendarIcon className="w-10 h-10 text-white" />
            </div>
            <h2 className="text-2xl font-black text-white tracking-tight leading-tight px-4">
              {event ? (event.status === 'pending' ? 'Demande' : 'Fiche') : (role === 'manager' ? 'Planification' : 'Demande')}
            </h2>
            <div className="flex items-center justify-center gap-2 mt-3">
              <div className="h-px w-4 bg-slate-800" />
              <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-600">{groupName}</p>
              <div className="h-px w-4 bg-slate-800" />
            </div>
          </div>

          {event && event.status === 'pending' && role === 'manager' && (
            <div className="mb-8 space-y-3 px-2">
              <button 
                onClick={handleApprove}
                disabled={loading}
                className="w-full h-14 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] shadow-xl shadow-emerald-950/40 transition-all flex items-center justify-center gap-3 active:scale-95"
              >
                <CalendarCheck className="w-5 h-5" /> Approuver
              </button>
              <button 
                onClick={handleReject}
                disabled={loading}
                className="w-full h-14 bg-slate-900 border border-slate-800 text-red-500 hover:bg-red-500/10 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-3"
              >
                <XCircle className="w-5 h-5" /> Refuser
              </button>
            </div>
          )}

          <nav className="space-y-3 px-2">
            <button 
              onClick={() => setActiveTab('info')}
              className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border ${
                activeTab === 'info' ? 'bg-slate-900 border-slate-700 text-white shadow-xl shadow-black/50' : 'text-slate-500 border-transparent hover:text-slate-300'
              }`}
            >
              <Edit3 className="w-5 h-5" /> Détails
            </button>
            <button 
              onClick={() => setActiveTab('material')}
              className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border ${
                activeTab === 'material' ? 'bg-slate-900 border-slate-700 text-white shadow-xl shadow-black/50' : 'text-slate-500 border-transparent hover:text-slate-300'
              }`}
            >
              <Package className="w-5 h-5" /> Matériel ({formData.assignedItemIds.length})
              {role === 'chef' && <ShieldCheck className="w-4 h-4 text-orange-500 ml-auto" />}
            </button>
            <button 
              onClick={() => setActiveTab('ai')}
              className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border ${
                activeTab === 'ai' ? 'bg-slate-900 border-slate-700 text-white shadow-xl shadow-black/50' : 'text-slate-500 border-transparent hover:text-slate-300'
              }`}
            >
              <Sparkles className="w-5 h-5 text-orange-400" /> Proposition IA
            </button>
            {event && (
              <button 
                onClick={generateEventMaterialList}
                className="w-full flex items-center gap-4 px-6 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border text-slate-500 border-transparent hover:text-orange-500 hover:bg-orange-500/5 mt-4"
              >
                <Download className="w-5 h-5" /> Feuille de route
              </button>
            )}
          </nav>

          <div className="mt-auto pt-10 px-2 pb-4">
            {event && canEdit && (
              <button
                onClick={handleDelete}
                className="w-full bg-red-950/10 hover:bg-red-500/10 border border-red-900/20 text-red-500/70 hover:text-red-500 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-3"
              >
                <Trash2 className="w-4 h-4" /> {event.status === 'pending' ? 'Supprimer' : 'Annuler'}
              </button>
            )}
          </div>
        </div>

        {/* Right Side: Content Area */}
        <div className="flex-1 overflow-y-auto p-10 custom-scrollbar bg-slate-950/20">
          <AnimatePresence mode="wait">
            {activeTab === 'info' && (
              <motion.form 
                key="info-tab"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                id="eventForm" 
                onSubmit={handleSubmit} 
                className="space-y-10"
              >
                {!canEdit && (
                   <div className="mb-4 p-5 bg-orange-500/5 border border-orange-500/20 rounded-3xl flex items-center gap-4">
                      <div className="w-10 h-10 bg-orange-500/10 rounded-xl flex items-center justify-center">
                        <CalendarIcon className="w-5 h-5 text-orange-500" />
                      </div>
                      <span className="text-[10px] font-black text-orange-200 uppercase tracking-widest">
                        {event?.status === 'accepted' ? 'Événement validé - Consultation seule' : 'En attente de validation'}
                      </span>
                   </div>
                )}

                <div className="space-y-4 p-8 bg-slate-900/40 rounded-[40px] border border-slate-800 focus-within:border-orange-500/30 transition-all group">
                  <label className="block text-[10px] uppercase tracking-[0.3em] font-black text-slate-500 px-1">Intitulé de l'Opération</label>
                  <input
                    required
                    disabled={!canEdit}
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({...formData, title: e.target.value})}
                    className="w-full bg-transparent text-2xl font-black text-white outline-none placeholder:text-slate-800 disabled:opacity-50"
                    placeholder="Ex: Camp d'Hiver..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4 p-6 bg-slate-900/40 rounded-[32px] border border-slate-800 focus-within:border-orange-500/30 transition-all">
                    <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest flex items-center gap-2 px-1">
                       <CalendarIcon className="w-3 h-3 text-orange-500" /> Date de début
                    </label>
                    <input 
                      type="date"
                      disabled={!canEdit}
                      className="w-full bg-transparent text-white font-bold outline-none h-10 px-1 disabled:opacity-50"
                      value={format(formData.startDate, 'yyyy-MM-dd')}
                      onChange={e => setFormData({...formData, startDate: new Date(e.target.value)})}
                    />
                  </div>
                  <div className="space-y-4 p-6 bg-slate-900/40 rounded-[32px] border border-slate-800 focus-within:border-orange-500/30 transition-all">
                    <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest flex items-center gap-2 px-1">
                       <CalendarIcon className="w-3 h-3 text-orange-500" /> Date de fin
                    </label>
                    <input 
                      type="date"
                      disabled={!canEdit}
                      className="w-full bg-transparent text-white font-bold outline-none h-10 px-1 disabled:opacity-50"
                      value={format(formData.endDate, 'yyyy-MM-dd')}
                      onChange={e => setFormData({...formData, endDate: new Date(e.target.value)})}
                    />
                  </div>
                </div>

                <div className="space-y-6 pt-4">
                  <div className="space-y-4">
                    <label className="block text-[10px] uppercase tracking-[0.3em] font-black text-slate-500 px-1 italic">Unité Responsable</label>
                    <div className="relative">
                      <select
                        required
                        disabled={!canEdit}
                        value={formData.unit}
                        onChange={(e) => setFormData({...formData, unit: e.target.value})}
                        className="w-full bg-slate-900/40 h-16 rounded-[28px] border border-slate-800 px-6 text-sm font-bold text-white appearance-none focus:border-orange-500/30 transition-all outline-none disabled:opacity-50"
                      >
                        <option value="" disabled>Sélectionner l'unité de l'événement...</option>
                        {units.map(u => <option key={u.name} value={u.name}>{u.name}</option>)}
                      </select>
                      <ChevronRight className="absolute right-6 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-600 rotate-90 pointer-events-none" />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className="block text-[10px] uppercase tracking-[0.3em] font-black text-slate-500 px-1 italic">Lieu & Itinéraire</label>
                    <div className="relative group">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={formData.location}
                        onChange={(e) => setFormData({...formData, location: e.target.value})}
                        placeholder="Ex: Terrain de camp, 12 Rue Maubuisson..."
                        className="w-full bg-slate-900/40 h-16 rounded-[28px] border border-slate-800 pl-14 pr-6 text-sm font-bold text-white outline-none focus:border-orange-500/30 transition-all disabled:opacity-50"
                      />
                      <MapPin className="absolute left-6 top-1/2 -translate-y-1/2 w-5 h-5 text-orange-500/50 group-focus-within:text-orange-500 transition-colors" />
                    </div>
                  </div>

                  <div className="space-y-6">
                    <label className="block text-[10px] uppercase tracking-[0.3em] font-black text-slate-500 px-1 italic">Type d'Activité</label>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {(['meeting', 'outing', 'camp', 'other'] as EventType[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setFormData({...formData, type: t})}
                          className={`
                            px-4 py-8 rounded-[32px] text-[10px] font-black uppercase tracking-widest transition-all border flex flex-col items-center gap-4 relative overflow-hidden group
                            ${formData.type === t 
                              ? 'bg-orange-600 border-orange-500 text-white shadow-[0_20px_40px_-10px_rgba(234,88,12,0.3)]' 
                              : 'bg-slate-950/40 border-slate-800 text-slate-600 hover:border-slate-700 hover:text-slate-300'}
                            ${!canEdit ? 'opacity-50 cursor-not-allowed' : 'hover:-translate-y-1'}
                          `}
                        >
                          <div className={`p-3 rounded-2xl transition-colors ${formData.type === t ? 'bg-white/20' : 'bg-slate-900'}`}>
                            {t === 'meeting' ? <Users className="w-5 h-5" /> : 
                             t === 'outing' ? <MapPin className="w-5 h-5" /> : 
                             t === 'camp' ? <CalendarIcon className="w-5 h-5" /> : 
                             <Info className="w-5 h-5" />}
                          </div>
                          {getTypeName(t)}
                          {formData.type === t && (
                            <motion.div layoutId="type-active" className="absolute bottom-0 left-0 right-0 h-1 bg-white/40" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className="block text-[10px] uppercase tracking-[0.3em] font-black text-slate-500 px-1 italic">Objectifs & Logistique</label>
                    <textarea
                      disabled={!canEdit}
                      value={formData.description}
                      onChange={(e) => setFormData({...formData, description: e.target.value})}
                      className="w-full bg-slate-900/40 rounded-[32px] border border-slate-800 p-8 text-sm font-medium text-slate-300 min-h-[160px] outline-none focus:border-orange-500/30 transition-all resize-none disabled:opacity-50"
                      placeholder="Décrivez les besoins spécifiques, itinéraire ou matériel particulier..."
                    />
                  </div>

                  {canEdit && (
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full h-16 bg-white hover:bg-orange-500 text-slate-950 hover:text-white font-black uppercase tracking-[0.3em] rounded-[24px] transition-all shadow-2xl shadow-black/40 ring-4 ring-black/10 mt-12 mb-4 group"
                    >
                      <span className="flex items-center justify-center gap-3">
                        {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : <ShieldCheck className="w-6 h-6 group-hover:rotate-12 transition-transform" />}
                        {loading ? 'Finalisation...' : (event ? 'Synchroniser les données' : (role === 'manager' ? 'Lancer la planification' : 'Soumettre le projet'))}
                      </span>
                    </button>
                  )}
                </div>
              </motion.form>
            )}

            {activeTab === 'material' && (
              <motion.div
                key="material-tab"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <div className="p-5 bg-blue-500/5 border border-blue-500/20 rounded-3xl flex items-center gap-4">
                  <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center">
                    <Package className="w-5 h-5 text-blue-400" />
                  </div>
                  <span className="text-[10px] font-black text-blue-100 uppercase tracking-widest">
                    {role === 'chef' 
                      ? 'Proposez le matériel nécessaire. Votre demande sera validée par le responsable.' 
                      : (event && event.status === 'pending' 
                          ? 'Révision et validation de la demande de matériel.' 
                          : 'Gestion du matériel de l\'opération.')}
                  </span>
                </div>

                <div className="flex items-center justify-between px-2">
                  <div>
                    <h3 className="text-2xl font-black text-white tracking-tight uppercase">Barda Opérationnel</h3>
                    <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.2em] mt-1 italic">
                     {canEdit ? 'Assignation des ressources' : 'Inventaire scellé'}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-center">
                     <Package className="w-6 h-6 text-slate-700" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[500px] overflow-y-auto pr-4 custom-scrollbar pb-4">
                    {stockItems.map(item => {
                      const reason = unavailableReasons.get(item.id);
                      const isUnavailable = !!reason;
                      const isSelected = formData.assignedItemIds.includes(item.id);
                      
                      return (
                       <button
                        key={item.id}
                        type="button"
                        disabled={isUnavailable || !canEdit}
                        onClick={() => toggleMaterial(item.id)}
                        className={`
                          p-8 rounded-[40px] border transition-all flex flex-col gap-4 text-left group relative backdrop-blur-sm
                          ${isSelected 
                            ? 'bg-orange-600/10 border-orange-500 text-white shadow-2xl shadow-orange-950/20' 
                            : isUnavailable 
                               ? 'bg-slate-950/20 border-slate-900 opacity-40 cursor-not-allowed'
                               : 'bg-slate-900/40 border-slate-800 text-slate-500 hover:border-slate-700 hover:scale-[1.02] active:scale-95'}
                        `}
                       >
                         <div className="flex items-center justify-between w-full">
                            <div className="w-12 h-12 rounded-2xl bg-slate-950 flex items-center justify-center border border-slate-800 group-hover:border-slate-700 transition-colors">
                              <Package className={`w-6 h-6 ${isSelected ? 'text-orange-500' : isUnavailable ? 'text-slate-800' : 'text-slate-700'}`} />
                            </div>
                            <div className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center transition-all ${
                              isSelected ? 'bg-orange-500 border-orange-500' : isUnavailable ? 'border-slate-900 bg-slate-950' : 'border-slate-800'
                            }`}>
                              {isSelected && <Check className="w-4 h-4 text-white" />}
                              {isUnavailable && reason === 'maintenance' && <Wrench className="w-4 h-4 text-red-500" />}
                            </div>
                         </div>
                         <div>
                            <span className={`text-sm font-black uppercase tracking-tight block ${isSelected ? 'text-white' : 'text-slate-300'}`}>{item.name}</span>
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 mt-1 block italic">{item.category}</span>
                         </div>
                         
                         {isUnavailable && (
                           <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 rounded-[40px] backdrop-blur-[2px]">
                             <span className="text-[9px] font-black uppercase tracking-[0.2em] text-red-500 bg-red-950/40 px-4 py-2 rounded-full border border-red-900/40">
                               {reason === 'maintenance' ? 'Hors Service' : 'Déjà Réservé'}
                             </span>
                           </div>
                         )}
                       </button>
                      );
                    })}
                </div>

                <div className="flex justify-end pt-8">
                  <button
                    onClick={() => setActiveTab('info')}
                    className="h-16 px-12 bg-white text-slate-950 font-black uppercase tracking-[0.2em] rounded-[24px] hover:bg-emerald-500 hover:text-white transition-all shadow-xl"
                  >
                    {role === 'manager' ? 'Confirmer la Sélection' : 'Enregistrer la Liste'}
                  </button>
                </div>
              </motion.div>
            )}

            {activeTab === 'ai' && (
              <motion.div
                key="ai-tab"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <div className="bg-orange-500/5 border border-orange-500/20 p-8 rounded-[40px] flex gap-6 items-center">
                  <div className="p-4 bg-orange-500 rounded-[24px] shadow-2xl shadow-orange-900/40 shrink-0">
                    <Sparkles className="w-8 h-8 text-white" />
                  </div>
                  <div className="space-y-2">
                    <h4 className="text-lg font-black text-white uppercase tracking-tight">Assistant Logistique Scout</h4>
                    <p className="text-[11px] text-slate-500 leading-relaxed italic">
                      L'IA optimise vos besoins en matériel selon les normes scoutes de sécurité et de mixité.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {[
                    { label: 'Météo prévue', icon: Cloud, value: aiParams.weather, key: 'weather', placeholder: 'Ex: Ensoleillé...' },
                    { label: 'Lieu & Habitat', icon: MapPin, value: aiParams.location, key: 'location', placeholder: 'Ex: Camping...' },
                    { label: 'Filles', icon: Users, value: aiParams.numYouthGirls, key: 'numYouthGirls', type: 'number' },
                    { label: 'Garçons', icon: Users, value: aiParams.numYouthBoys, key: 'numYouthBoys', type: 'number' },
                    { label: 'Chefs', icon: ShieldCheck, value: aiParams.numLeaders, key: 'numLeaders', type: 'number' }
                  ].map((field) => (
                    <div key={field.key} className="space-y-3 p-5 bg-slate-900/40 rounded-[32px] border border-slate-800 focus-within:border-orange-500/30 transition-all">
                      <label className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-500 flex items-center gap-2 px-1">
                        <field.icon className="w-3 h-3 text-orange-500" /> {field.label}
                      </label>
                      <input 
                        type={field.type || 'text'}
                        disabled={!canEdit}
                        className="w-full bg-transparent text-white font-bold outline-none placeholder:text-slate-800"
                        placeholder={field.placeholder}
                        value={field.value}
                        onChange={e => setAiParams({...aiParams, [field.key]: field.type === 'number' ? parseInt(e.target.value) || 0 : e.target.value})}
                      />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={aiLoading || !canEdit}
                  onClick={async () => {
                    setAiLoading(true);
                    try {
                      const result = await aiLogisticService.generateMaterialList(aiParams, stockItems);
                      setAiResult(result);
                    } catch (err) {
                      alert("Erreur lors de la génération IA.");
                    } finally {
                      setAiLoading(false);
                    }
                  }}
                  className="w-full h-16 bg-white text-slate-950 font-black uppercase tracking-[0.2em] rounded-3xl hover:bg-orange-500 hover:text-white transition-all shadow-2xl shadow-black/20 flex items-center justify-center gap-4 disabled:opacity-20 disabled:grayscale"
                >
                  {aiLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Sparkles className="w-6 h-6" />}
                  {aiLoading ? 'Génération en cours...' : 'Actionner l\'IA Logistique'}
                </button>

                {aiResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-8 pt-8 border-t border-slate-800"
                  >
                    {aiResult.shortages?.length > 0 && (
                      <div className="bg-red-500/5 border border-red-500/20 p-8 rounded-[40px] space-y-4">
                        <div className="flex items-center gap-3 text-red-500">
                          <AlertTriangle className="w-5 h-5 shrink-0" />
                          <p className="text-[10px] font-black uppercase tracking-widest">Alerte : Pénuries</p>
                        </div>
                        <div className="space-y-2">
                          {aiResult.shortages.map((s, i) => (
                             <div key={i} className="text-[10px] bg-red-950/20 p-4 rounded-2xl border border-red-900/30 text-red-200/70 italic">
                               <strong className="text-red-400">{s.category} :</strong> {s.reason}
                             </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="bg-slate-950/40 p-8 rounded-[40px] border border-slate-800">
                      <h5 className="text-[9px] font-black text-orange-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <Info className="w-3 h-3" /> Recommandation IA
                      </h5>
                      <p className="text-slate-400 text-[11px] leading-relaxed italic">"{aiResult.summary}"</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {aiResult.recommendations.map((rec, i) => {
                        const item = stockItems.find(it => it.id === rec.itemId);
                        if (!item) return null;
                        return (
                          <div key={i} className="flex items-center gap-5 bg-slate-900/40 p-5 rounded-[32px] border border-slate-800 hover:border-orange-500/30 transition-all group">
                            <div className="w-12 h-12 rounded-2xl bg-orange-500/10 flex items-center justify-center text-orange-500 font-black text-sm shrink-0">
                              {rec.quantity}x
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[11px] font-black text-white truncate uppercase tracking-tight">{item.name}</p>
                              <p className="text-[9px] text-slate-500 mt-1 leading-snug truncate uppercase italic">{rec.reason}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        const newIds = [...new Set([...formData.assignedItemIds, ...aiResult.recommendations.map(r => r.itemId)])];
                        setFormData({ ...formData, assignedItemIds: newIds });
                        setActiveTab('material');
                      }}
                      className="w-full py-6 rounded-[32px] bg-orange-600 text-white text-[10px] font-black uppercase tracking-[0.3em] shadow-2xl shadow-orange-950/40 hover:scale-[1.02] transition-all"
                    >
                      Valider et Importer la proposition
                    </button>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
      </AnimatePresence>
    </div>
  );
};

