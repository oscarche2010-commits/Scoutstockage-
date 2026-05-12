import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  updateDoc, 
  doc, 
  serverTimestamp,
  and,
  Timestamp
} from 'firebase/firestore';
import { db, auth } from '../../lib/firebase';
import { handleFirestoreError } from '../../lib/firestoreUtils';
import { Item, OperationType } from '../../types';
import { notificationService, NotificationType } from '../../services/notificationService';
import { 
  Wrench, 
  CheckCircle, 
  AlertTriangle,
  ArrowRight,
  Info,
  Download
} from 'lucide-react';
import { motion } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';

export const MaintenanceView = () => {
  const [defectiveItems, setDefectiveItems] = useState<Item[]>([]);
  const [groupName, setGroupName] = useState('ScoutStock');
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<'manager' | 'chef' | null>(null);

  useEffect(() => {
    if (!auth.currentUser) return;

    // Fetch User Profile for Group Name & GroupId
    const unsubProfile = onSnapshot(doc(db, 'userProfiles', auth.currentUser.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setGroupName(data.groupName || 'ScoutStock');
        setUserRole(data.role || 'chef');
        const groupId = data.groupId;

        if (groupId) {
          // Fetch events to check priorities
          const eventsQuery = query(
            collection(db, 'events'),
            where('groupId', '==', groupId),
            where('status', '==', 'accepted'),
            where('endDate', '>=', Timestamp.now())
          );

          const q = query(
            collection(db, 'items'), 
            where('groupId', '==', groupId),
            where('condition', '==', 'defective')
          );

          const unsubEvents = onSnapshot(eventsQuery, (eventSnap) => {
            const upcomingEvents = eventSnap.docs.map(d => ({ id: d.id, ...d.data() }));

            onSnapshot(q, (snapshot) => {
              const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Item));
              
              // Sort by: 1. Needed for upcoming event, 2. severity (descending), 3. name
              const sortedDocs = [...docs].sort((a, b) => {
                const isANeeded = upcomingEvents.some(e => (e as any).assignedItemIds?.includes(a.id));
                const isBNeeded = upcomingEvents.some(e => (e as any).assignedItemIds?.includes(b.id));

                if (isANeeded && !isBNeeded) return -1;
                if (!isANeeded && isBNeeded) return 1;

                const sevA = a.maintenanceSeverity || 1;
                const sevB = b.maintenanceSeverity || 1;
                if (sevB !== sevA) return sevB - sevA;
                return a.name.localeCompare(b.name);
              });
              setDefectiveItems(sortedDocs);
              setLoading(false);
            }, (error) => {
              handleFirestoreError(error, OperationType.LIST, 'items');
            });
          });

          return () => unsubEvents();
        }
      }
    });

    return () => {
      unsubProfile();
    };
  }, []);

  const generateMaintenanceReport = () => {
    const doc = new jsPDF();
    doc.setFontSize(22);
    doc.setTextColor(220, 38, 38);
    doc.text('Journal de Maintenance - ScoutStock', 14, 25);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Généré le ${format(new Date(), 'dd/MM/yyyy HH:mm')} | Groupe: ${groupName}`, 14, 32);
    
    const tableData = defectiveItems.map(i => [
      i.id.toUpperCase().substring(0, 8),
      i.name,
      i.category,
      i.maintenanceSeverity === 5 ? 'CRITIQUE' : 
      i.maintenanceSeverity === 4 ? 'ÉLEVÉE' : 
      i.maintenanceSeverity === 3 ? 'MOYENNE' : 
      i.maintenanceSeverity === 2 ? 'FAIBLE' : 'MINIME',
      i.defectDescription || 'Non renseigné'
    ]);

    autoTable(doc, {
      startY: 40,
      head: [['Réf', 'Matériel', 'Catégorie', 'Gravité', 'Problème']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [220, 38, 38], textColor: [255, 255, 255], fontStyle: 'bold' },
      styles: { fontSize: 9 }
    });

    doc.save(`Journal_Maintenance_${groupName}_${format(new Date(), 'yyyyMMdd')}.pdf`);
  };

  const handleRepair = async (item: Item) => {
    try {
      await updateDoc(doc(db, 'items', item.id), {
        condition: 'good',
        defectDescription: '',
        maintenanceSeverity: 1,
        reportedBy: null, // Clear reporter info
        reporterName: null,
        updatedAt: serverTimestamp()
      });

      // Notify the reporter if exists
      if (item.reportedBy) {
         await notificationService.send({
            userId: item.reportedBy,
            groupId: item.groupId,
            title: 'Matériel Réparé',
            message: `Le matériel "${item.name}" que vous aviez signalé est à nouveau en bon état.`,
            type: NotificationType.ITEM_REPAIRED,
            link: 'stock'
         });
      }

      await notificationService.notifyManagers(
        item.groupId,
        'Matériel Réparé',
        `${auth.currentUser?.displayName || 'Un responsable'} a validé la réparation de "${item.name}".`,
        NotificationType.ITEM_REPAIRED,
        'maintenance'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `items/${item.id}`);
    }
  };

  if (userRole === null) {
     return (
       <div className="min-h-[400px] flex items-center justify-center">
         <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
       </div>
     );
  }

  const getSeverityConfig = (level: number = 1) => {
    if (level >= 5) return { color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/30', shadow: 'shadow-[0_0_15px_rgba(239,68,68,0.2)]', icon: <AlertTriangle className="w-7 h-7 text-red-500" />, label: 'CRITIQUE' };
    if (level >= 4) return { color: 'text-orange-500', bg: 'bg-orange-500/10', border: 'border-orange-500/30', shadow: 'shadow-[0_0_15px_rgba(249,115,22,0.15)]', icon: <AlertTriangle className="w-7 h-7 text-orange-500" />, label: 'ÉLEVÉE' };
    if (level >= 3) return { color: 'text-yellow-500', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', shadow: 'shadow-[0_0_15px_rgba(234,179,8,0.1)]', icon: <AlertTriangle className="w-7 h-7 text-yellow-500" />, label: 'MOYENNE' };
    return { color: 'text-blue-500', bg: 'bg-blue-500/10', border: 'border-blue-500/30', shadow: 'shadow-none', icon: <AlertTriangle className="w-7 h-7 text-blue-500" />, label: 'FAIBLE' };
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <h1 className="text-4xl font-black text-white tracking-tight">Atelier Maintenance</h1>
          <p className="text-slate-500 font-bold uppercase tracking-[0.2em] text-[10px]">Diagnostiques & Réparations • {groupName}</p>
        </div>
        {defectiveItems.length > 0 && (
          <button
            onClick={generateMaintenanceReport}
            className="flex items-center gap-2 px-6 py-3 bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 hover:text-white hover:border-slate-600 transition-all font-black text-[10px] uppercase tracking-widest shadow-xl"
          >
            <Download className="w-4 h-4" />
            Exporter Journal
          </button>
        )}
      </header>

      <div className="grid grid-cols-1 gap-6">
        {defectiveItems.length > 0 ? (
          defectiveItems.map((item) => {
            const config = getSeverityConfig(item.maintenanceSeverity);
            return (
              <motion.div
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                key={item.id}
                className={`group relative bg-slate-900/40 border ${config.border} rounded-[32px] p-8 flex flex-col md:flex-row md:items-center gap-8 ${config.shadow} transition-all duration-500`}
              >
                <div className={`w-20 h-20 ${config.bg} border-2 ${config.border} rounded-3xl flex flex-col items-center justify-center flex-shrink-0 animate-pulse-slow`}>
                  {config.icon}
                  <span className={`text-[8px] font-black mt-1 ${config.color} tracking-tighter`}>{config.label}</span>
                </div>

                <div className="flex-1 space-y-4">
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">{item.category}</span>
                    <h3 className="text-2xl font-black text-white tracking-tight">{item.name}</h3>
                  </div>
                  
                  <div className="bg-slate-950/80 p-6 rounded-[24px] border border-slate-800 flex gap-4">
                    <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center flex-shrink-0 border border-slate-800">
                      <Info className={`w-5 h-5 ${config.color}`} />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[9px] font-black text-slate-500 uppercase tracking-widest">Rapport de défaut</span>
                      <p className="text-slate-300 font-medium italic leading-relaxed">
                        "{item.defectDescription || 'Aucune précision technique fournie par l\'utilisateur.'}"
                      </p>
                    </div>
                  </div>
                </div>

                {userRole === 'manager' && (
                  <button
                    onClick={() => handleRepair(item)}
                    className="md:self-center h-20 px-10 bg-white text-slate-950 rounded-3xl font-black text-[11px] uppercase tracking-[0.2em] hover:bg-emerald-500 hover:text-white transition-all shadow-xl flex items-center justify-center gap-4 group"
                  >
                    <CheckCircle className="w-5 h-5" />
                    Valider Réparation
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>
                )}
              </motion.div>
            );
          })
        ) : (
          !loading && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="py-32 flex flex-col items-center justify-center bg-slate-900/20 rounded-[40px] border-2 border-dashed border-slate-800/50"
            >
              <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mb-6">
                <Wrench className="w-10 h-10 text-emerald-500" />
              </div>
              <h3 className="text-xl font-bold text-slate-400 mb-2">Tout est opérationnel</h3>
              <p className="text-slate-600 text-sm max-w-xs text-center leading-relaxed">
                Aucun matériel n'est actuellement en attente de maintenance.
              </p>
            </motion.div>
          )
        )}
      </div>
    </div>
  );
};
