import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  onSnapshot, 
  doc,
  limit, 
  orderBy,
  where
} from 'firebase/firestore';
import { db, auth } from '../../lib/firebase';
import { handleFirestoreError, OperationType } from '../../lib/firestoreUtils';
import { Item, ScoutEvent, Category, UnitConfig } from '../../types';
import { 
  BarChart3, 
  Package, 
  Calendar, 
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Activity,
  ChevronRight,
  ShieldAlert
} from 'lucide-react';
import { motion } from 'motion/react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

export const HomeView = ({ setView }: { setView: (v: any) => void }) => {
  const [stats, setStats] = useState({
    items: 0,
    categories: 0,
    defective: 0,
    events: 0,
    deployed: 0,
    health: 0
  });
  const [recentItems, setRecentItems] = useState<Item[]>([]);
  const [nextEvent, setNextEvent] = useState<ScoutEvent | null>(null);
  const [units, setUnits] = useState<UnitConfig[]>([]);
  const [profile, setProfile] = useState({ groupName: 'ScoutStock', location: 'Non renseigné', territory: 'Région', memberCount: 0, role: 'chef' as 'manager' | 'chef' });
  const [pendingRequests, setPendingRequests] = useState<ScoutEvent[]>([]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;

    let unsubItems: (() => void) | null = null;
    let unsubCategories: (() => void) | null = null;
    let unsubEvents: (() => void) | null = null;
    let unsubRequests: (() => void) | null = null;

    const unsubProfile = onSnapshot(doc(db, 'userProfiles', uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const role = data.role || 'chef';
        setProfile({ 
          groupName: data.groupName || 'ScoutStock', 
          location: data.location || 'Non renseigné',
          territory: data.territory || 'Région',
          memberCount: data.memberCount || 0,
          role: role
        });
        const rawUnits = data.units || [];
        const formattedUnits = rawUnits.map((u: any) => 
          typeof u === 'string' ? { name: u, color: '#64748b' } : u
        ) as UnitConfig[];
        setUnits(formattedUnits);

        const groupId = data.groupId;
        if (groupId) {
          // Cleanup existing before restarting
          if (unsubItems) unsubItems();
          if (unsubCategories) unsubCategories();
          if (unsubEvents) unsubEvents();
          if (unsubRequests) unsubRequests();

          unsubItems = onSnapshot(query(collection(db, 'items'), where('groupId', '==', groupId)), (snap) => {
            const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Item));
            const defective = docs.filter(i => i.condition === 'defective').length;
            const health = docs.length > 0 ? Math.round(((docs.length - defective) / docs.length) * 100) : 100;
            
            setStats(prev => ({
              ...prev,
              items: docs.length,
              defective,
              health
            }));
            
            const sorted = [...docs].sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setRecentItems(sorted.slice(0, 3));
          }, (error) => {
              if (auth.currentUser) {
                handleFirestoreError(error, OperationType.LIST, 'items');
              }
            });

          unsubCategories = onSnapshot(query(collection(db, 'categories'), where('groupId', '==', groupId)), (snap) => {
            setStats(prev => ({ ...prev, categories: snap.size }));
          }, (error) => {
            if (auth.currentUser) {
              handleFirestoreError(error, OperationType.LIST, 'categories');
            }
          });

          unsubEvents = onSnapshot(query(collection(db, 'events'), where('groupId', '==', groupId), where('status', '==', 'accepted')), (snap) => {
            const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as ScoutEvent));
            const future = docs.filter(e => e.startDate.toMillis() > Date.now());
            setNextEvent(future.sort((a, b) => a.startDate.toMillis() - b.startDate.toMillis())[0] || null);
            
            const deployedIds = new Set<string>();
            future.forEach(e => e.assignedItemIds?.forEach(id => deployedIds.add(id)));
            
            setStats(prev => ({ 
              ...prev, 
              events: docs.length,
              deployed: deployedIds.size
            }));
          }, (error) => {
            if (auth.currentUser) {
              handleFirestoreError(error, OperationType.LIST, 'events');
            }
          });

          // For managers, track pending requests. For chefs, maybe track their own?
          const qRequests = role === 'manager' 
            ? query(collection(db, 'events'), where('groupId', '==', groupId), where('status', '==', 'pending'))
            : query(collection(db, 'events'), where('groupId', '==', groupId), where('status', '==', 'pending'), where('requestedBy', '==', uid));

          unsubRequests = onSnapshot(qRequests, (snap) => {
            setPendingRequests(snap.docs.map(d => ({ id: d.id, ...d.data() } as ScoutEvent)));
          }, (error) => {
            if (auth.currentUser) {
              handleFirestoreError(error, OperationType.LIST, 'events');
            }
          });
        }
      }
    }, (error) => {
      if (auth.currentUser) {
        handleFirestoreError(error, OperationType.GET, `userProfiles/${uid}`);
      }
    });

    return () => {
      unsubProfile();
      if (unsubItems) unsubItems();
      if (unsubCategories) unsubCategories();
      if (unsubEvents) unsubEvents();
      if (unsubRequests) unsubRequests();
    };
  }, []);

  return (
    <div className="space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-orange-500">
            {profile.territory !== 'Région' ? profile.territory : 'Scouts et Guides de France'} • {profile.location !== 'Non renseigné' ? profile.location : 'Local Territorial'}
          </p>
          <h1 className="text-5xl font-black text-white tracking-tight uppercase">
            Tableau de <span className="text-orange-500">Bord</span>
          </h1>
          <p className="text-slate-500 font-medium">Synthèse opérationnelle pour le groupe <span className="text-white">{profile.groupName}</span>.</p>
        </div>
        <div className="flex gap-4">
           <div className="px-6 py-4 bg-emerald-500/10 rounded-2xl border border-emerald-500/20 text-center min-w-[140px] shadow-lg shadow-emerald-950/20">
              <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest mb-1">Santé Stock</p>
              <p className="text-white text-xl font-black tracking-tighter">{stats.health}% <span className="text-[10px] text-emerald-500 uppercase">En état</span></p>
           </div>
           <div className="px-6 py-4 bg-orange-500/10 rounded-2xl border border-orange-500/20 text-center min-w-[140px] shadow-lg shadow-orange-950/20">
              <p className="text-[10px] font-black text-orange-500 uppercase tracking-widest mb-1">Effectif</p>
              <p className="text-white text-xl font-black tracking-tighter">{profile.memberCount} <span className="text-[10px] text-orange-500 uppercase">Scouts</span></p>
           </div>
        </div>
      </div>

      {/* Primary Stats Grid */}
      <div className="stats-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          icon={<Package className="w-5 h-5 text-orange-500" />}
          label="Inventaire Total"
          value={stats.items}
          color="bg-orange-500/10"
          onClick={() => setView('stock')}
        />
        <StatCard 
          icon={<ShieldAlert className="w-5 h-5 text-red-500" />}
          label="Maintenance Requise"
          value={stats.defective}
          color="bg-red-500/10"
          alert={stats.defective > 0}
          onClick={() => setView('maintenance')}
        />
        <StatCard 
          icon={<Activity className="w-5 h-5 text-emerald-500" />}
          label="Matériel Déployé"
          value={stats.deployed}
          color="bg-emerald-500/10"
          onClick={() => setView('calendar')}
        />
        <StatCard 
          icon={<TrendingUp className="w-5 h-5 text-blue-500" />}
          label="Activités Totales"
          value={stats.events}
          color="bg-blue-500/10"
          onClick={() => setView('calendar')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Next Event Widget & Pending Requests */}
        <div className="lg:col-span-1 space-y-8">
          <div className="space-y-6">
            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500">Prochaine Échéance</h3>
            {nextEvent ? (
              <motion.div 
                whileHover={{ scale: 1.02 }}
                onClick={() => setView('calendar')}
                className="bg-brand-card p-8 rounded-[32px] border border-orange-500/20 shadow-xl shadow-orange-950/20 cursor-pointer group relative overflow-hidden"
              >
                <div 
                  className="absolute top-0 right-0 w-24 h-24 blur-3xl opacity-50"
                  style={{ backgroundColor: units.find(u => u.name === nextEvent.unit)?.color || '#f97316' }}
                />
                <div className="flex items-center gap-4 mb-6">
                   <div className="p-3 rounded-2xl shadow-lg shadow-black/20" style={{ backgroundColor: units.find(u => u.name === nextEvent.unit)?.color || '#f97316' }}>
                      <Calendar className="w-6 h-6 text-white" />
                   </div>
                   <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-orange-500">
                        {format(nextEvent.startDate.toDate(), 'EEEE dd MMMM', { locale: fr })}
                      </p>
                      <h4 className="text-xl font-bold text-white group-hover:text-orange-500 transition-colors uppercase tracking-tight line-clamp-1">
                        {nextEvent.title}
                      </h4>
                   </div>
                </div>
                <div className="flex items-center gap-3 text-slate-400 text-xs font-bold uppercase tracking-widest">
                  <Calendar className="w-4 h-4 text-orange-500" />
                  <span>Du {format(nextEvent.startDate.toDate(), 'dd/MM')} au {format(nextEvent.endDate.toDate(), 'dd/MM')}</span>
                </div>
                <p className="mt-4 text-slate-500 text-sm italic line-clamp-2 leading-relaxed">
                  {nextEvent.description || "Préparez votre équipement pour cette sortie."}
                </p>
                <div className="mt-8 pt-6 border-t border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: units.find(u => u.name === nextEvent.unit)?.color || '#f97316' }} />
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">{nextEvent.unit}</span>
                  </div>
                  <ChevronRight className="w-5 h-5 text-orange-500" />
                </div>
              </motion.div>
            ) : (
              <div className="bg-slate-900/30 p-8 rounded-[32px] border-2 border-dashed border-slate-800 text-center">
                <Calendar className="w-10 h-10 text-slate-700 mx-auto mb-4" />
                <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">Repos programmé</p>
              </div>
            )}
          </div>

          {/* Pending Requests Section */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500">
                {profile.role === 'manager' ? 'Demandes en attente' : 'Mes demandes'}
              </h3>
              {pendingRequests.length > 0 && (
                <span className="px-2 py-0.5 bg-orange-600 text-white text-[10px] font-black rounded-full animate-pulse">
                  {pendingRequests.length}
                </span>
              )}
            </div>
            <div className="space-y-3">
              {pendingRequests.slice(0, 3).map((req) => (
                <motion.div 
                  key={req.id}
                  onClick={() => setView('calendar')}
                  className="p-4 bg-slate-900/50 border border-slate-800 rounded-2xl cursor-pointer hover:border-orange-500/30 transition-all group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-slate-950 rounded-lg flex items-center justify-center border border-slate-800">
                        <Activity className="w-4 h-4 text-slate-500" />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-white group-hover:text-orange-500 transition-colors uppercase tracking-tight truncate max-w-[120px]">{req.title}</h5>
                        <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest">
                          {format(req.startDate.toDate(), 'dd MMM')}
                        </p>
                      </div>
                    </div>
                    <div className="text-[8px] font-black uppercase tracking-widest px-2 py-1 bg-orange-500/10 text-orange-500 border border-orange-500/20 rounded-md">
                      En attente
                    </div>
                  </div>
                </motion.div>
              ))}
              {pendingRequests.length === 0 && (
                <div className="p-6 bg-slate-950/20 rounded-2xl border border-slate-900 text-center">
                  <p className="text-[10px] font-bold text-slate-700 uppercase tracking-widest">Aucune demande</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recent Items Widget */}
        <div className="recent-activities lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500">Derniers ajouts</h3>
            <button 
              onClick={() => setView('stock')}
              className="text-[10px] font-black uppercase tracking-widest text-orange-500 hover:underline flex items-center gap-1"
            >
              Voir tout <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-3">
            {recentItems.map((item, i) => (
              <motion.div 
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.1 }}
                key={item.id}
                className="bg-slate-900/50 border border-slate-800 p-5 rounded-2xl flex items-center justify-between group hover:bg-slate-900 transition-all shadow-sm"
              >
                <div className="flex items-center gap-5">
                  <div className="w-12 h-12 bg-slate-950 rounded-xl flex items-center justify-center border border-slate-800 group-hover:border-orange-500/30 transition-all">
                    <Package className="w-5 h-5 text-slate-500 group-hover:text-orange-500" />
                  </div>
                  <div>
                    <h5 className="text-white font-bold tracking-tight">{item.name}</h5>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-600">{item.category}</span>
                    </div>
                  </div>
                </div>
                <div className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${
                  item.condition === 'good' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-red-500/10 border-red-500/30 text-red-500'
                }`}>
                  {item.condition === 'good' ? 'Parfait' : 'Défectueux'}
                </div>
              </motion.div>
            ))}
            {recentItems.length === 0 && (
              <div className="text-center py-10 bg-slate-950/30 rounded-2xl border-2 border-dashed border-slate-900">
                <p className="text-sm font-bold text-slate-700 uppercase tracking-widest">Hangar vide</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Group Efficiency Section */}
      <div className="bg-slate-950/40 border border-slate-800/50 p-10 rounded-[40px] flex flex-col md:flex-row items-center justify-between gap-8 group">
        <div className="flex items-center gap-8">
           <div className="w-20 h-20 bg-orange-500/10 rounded-full flex items-center justify-center border border-orange-500/20 group-hover:scale-110 transition-transform">
              <TrendingUp className="w-10 h-10 text-orange-500" />
           </div>
           <div>
             <h3 className="text-2xl font-bold text-white tracking-tight uppercase">Performance Logistique</h3>
             <p className="text-slate-500 font-medium italic">Votre stock est actuellement à <span className="text-white">{stats.health}%</span> de sa capacité opérationnelle maximale.</p>
           </div>
        </div>
        <div className="flex gap-4">
           <div className="px-6 py-4 bg-slate-900/50 rounded-2xl border border-slate-800 text-center min-w-[120px] shadow-inner group-hover:border-orange-500/30 transition-colors">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Articles Actifs</p>
              <p className="text-white font-bold tracking-tight">{stats.items - stats.defective}</p>
           </div>
           <div className="px-6 py-4 bg-slate-900/50 rounded-2xl border border-slate-800 text-center min-w-[120px] shadow-inner group-hover:border-orange-500/30 transition-colors">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Besoin Réparation</p>
              <p className="text-white font-bold tracking-tight">{stats.defective}</p>
           </div>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ icon, label, value, color, alert, onClick }: { icon: React.ReactNode, label: string, value: number, color: string, alert?: boolean, onClick?: () => void }) => (
  <motion.div 
    whileHover={{ y: -5 }}
    onClick={onClick}
    className={`bg-brand-card p-6 rounded-3xl border border-slate-800 shadow-xl group relative overflow-hidden transition-all ${onClick ? 'cursor-pointer hover:border-orange-500/30' : ''}`}
  >
    {alert && (
      <div className="absolute top-0 right-0 w-2 h-full bg-red-500 shadow-[0_0_15px_rgba(239,68,68,0.5)]" />
    )}
    <div className={`w-12 h-12 ${color} rounded-2xl flex items-center justify-center mb-4 transition-transform group-hover:scale-110 shadow-inner`}>
      {icon}
    </div>
    <div className="space-y-1">
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 whitespace-nowrap">{label}</p>
      <div className="flex items-end justify-between">
        <p className="text-3xl font-black text-white tabular-nums tracking-tighter">
          {value}
        </p>
        {onClick && <ChevronRight className="w-4 h-4 text-slate-700 group-hover:text-orange-500 transition-colors" />}
      </div>
    </div>
  </motion.div>
); 
