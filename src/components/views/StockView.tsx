import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  collection, 
  query, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDoc,
  serverTimestamp,
  orderBy,
  where,
  Timestamp,
  getDocs
} from 'firebase/firestore';
import { db, auth } from '../../lib/firebase';
import { handleFirestoreError } from '../../lib/firestoreUtils';
import { Item, ScoutEvent, OperationType, ItemCondition, Category, UserRole } from '../../types';
import { notificationService, NotificationType } from '../../services/notificationService';
import { 
  Plus, 
  Search, 
  Filter, 
  Edit2, 
  Trash2, 
  AlertCircle,
  QrCode as QrIcon,
  Package,
  Wrench,
  XCircle,
  Archive,
  Settings,
  Download,
  Info,
  ExternalLink,
  ChevronRight,
  FileText,
  Calendar,
  Check,
  Loader2,
  X,
  AlertTriangle,
  CheckCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, startOfDay, endOfDay } from 'date-fns';
import { fr } from 'date-fns/locale';

// --- Components ---

const Toast = ({ message, type, onClose }: { message: string, type: 'error' | 'success', onClose: () => void }) => (
  <motion.div 
    initial={{ opacity: 0, y: -50, scale: 0.9 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, y: -50, scale: 0.9 }}
    className={`fixed top-8 left-1/2 -translate-x-1/2 z-[100] px-8 py-4 rounded-full border shadow-2xl flex items-center gap-4 backdrop-blur-md ${
      type === 'error' 
        ? 'bg-red-500/10 border-red-500/50 text-red-500' 
        : 'bg-emerald-500/10 border-emerald-500/50 text-emerald-500'
    }`}
  >
    {type === 'error' ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle className="w-5 h-5" />}
    <span className="text-xs font-black uppercase tracking-widest">{message}</span>
    <button onClick={onClose} className="ml-4 opacity-50 hover:opacity-100 transition-opacity">
      <XCircle className="w-4 h-4" />
    </button>
  </motion.div>
);

// --- Types ---
interface ItemModalProps {
  item?: Item | null;
  isOpen: boolean;
  onClose: () => void;
  onManageCategories: () => void;
  categories: Category[];
  userRole: UserRole;
  groupId: string;
}

interface CategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
}

interface ItemCardProps {
  item: Item;
  onEdit: () => void;
  onView: () => void;
  userRole: UserRole;
}

interface ItemDetailModalProps {
  item: Item | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: () => void;
  groupName: string;
  events: ScoutEvent[];
  userRole: UserRole;
}

// --- Main Component ---
export const StockView = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('ScoutStock');
  const [userRole, setUserRole] = useState<UserRole>('chef');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Tout');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [upcomingEvents, setUpcomingEvents] = useState<ScoutEvent[]>([]);
  const labelsGridRef = useRef<HTMLDivElement>(null);

  // Data Fetching Logic
  useEffect(() => {
    if (!auth.currentUser) return;

    // First fetch the profile to get groupId
    const unsubProfile = onSnapshot(doc(db, 'userProfiles', auth.currentUser.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setGroupId(data.groupId);
        setGroupName(data.groupName || 'ScoutStock');
        setUserRole(data.role || 'chef');
      }
    }, (error) => handleFirestoreError(error, OperationType.GET, `userProfiles/${auth.currentUser?.uid}`));

    return () => unsubProfile();
  }, []);

  // Chained listeners based on groupId
  useEffect(() => {
    if (!groupId) return;

    const unsubItems = onSnapshot(
      query(collection(db, 'items'), where('groupId', '==', groupId), orderBy('createdAt', 'desc')),
      (snap) => setItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as Item))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'items')
    );

    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), where('groupId', '==', groupId), orderBy('name', 'asc')),
      (snap) => setCategories(snap.docs.map(d => ({ id: d.id, ...d.data() } as Category))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
    );

    const unsubEvents = onSnapshot(
      query(collection(db, 'events'), where('groupId', '==', groupId), where('endDate', '>=', new Date()), orderBy('endDate', 'asc')),
      (snap) => setUpcomingEvents(snap.docs.map(d => ({ id: d.id, ...d.data() } as ScoutEvent))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'events')
    );

    return () => {
      unsubItems();
      unsubCats();
      unsubEvents();
    };
  }, [groupId]);

  // Filtering Logic
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase()) || 
                           item.description?.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = categoryFilter === 'Tout' || item.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [items, search, categoryFilter]);

  // Actions
  const generateStockReport = () => {
    const doc = new jsPDF();
    doc.setFontSize(22);
    doc.setTextColor(234, 88, 12);
    doc.text('Rapport d\'Inventaire - ScoutStock', 14, 25);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Généré le ${format(new Date(), 'dd/MM/yyyy HH:mm')} | Groupe: ${groupName}`, 14, 32);

    const tableData = items.map(item => [
      item.id.toUpperCase().substring(0, 8),
      item.name,
      item.category,
      item.condition === 'good' ? 'Opérationnel' : 'Maintenance',
      item.isBorrowable ? 'Oui' : 'Non'
    ]);

    autoTable(doc, {
      startY: 40,
      head: [['Réf', 'Nom', 'Catégorie', 'État', 'Prêtable']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [234, 88, 12], textColor: [255, 255, 255], fontStyle: 'bold' },
      styles: { fontSize: 9 }
    });

    doc.save(`Inventaire_${groupName}_${format(new Date(), 'yyyyMMdd')}.pdf`);
  };

  const generateLabelsSheet = async () => {
    if (!labelsGridRef.current) return;
    try {
      const dataUrl = await toPng(labelsGridRef.current, { cacheBust: true, quality: 1, pixelRatio: 2 });
      const link = document.createElement('a');
      link.download = `Planche_Etiquettes_${groupName}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Labels generation failed', err);
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Header Section */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <h1 className="text-4xl font-black text-white tracking-tight">Gestion du Stock</h1>
          <p className="text-slate-500 font-bold uppercase tracking-[0.2em] text-[10px]">Inventaire & Maintenance • {groupName}</p>
        </div>
        
        <div className="flex flex-wrap gap-2">
          {userRole === 'manager' && (
            <div className="flex gap-2 mr-2 border-r border-slate-800 pr-4">
              <ActionButton icon={<FileText />} onClick={generateStockReport} title="Exporter PDF" />
              <ActionButton icon={<QrIcon />} onClick={generateLabelsSheet} title="Planche Étiquettes" />
            </div>
          )}
          
          <button
            onClick={() => setIsCategoryModalOpen(true)}
            className="flex items-center gap-2 px-5 py-3 bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 hover:text-white hover:border-slate-600 transition-all font-black text-[10px] uppercase tracking-widest"
          >
            <Settings className="w-4 h-4" />
            Catégories
          </button>
          
          <button
            onClick={() => {
              setSelectedItem(null);
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 px-6 py-3 bg-orange-600 rounded-2xl text-white font-black text-[10px] uppercase tracking-widest hover:bg-orange-500 transition-all shadow-xl shadow-orange-950/20"
          >
            <Plus className="w-5 h-5" />
            Ajouter du matériel
          </button>
        </div>
      </header>

      {/* Filters Section */}
      <section className="space-y-6">
        <div className="relative group max-w-2xl">
          <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-500 w-5 h-5 group-focus-within:text-orange-500 transition-colors" />
          <input
            type="text"
            placeholder="Rechercher par nom ou description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-950/50 border border-slate-800 rounded-3xl pl-16 pr-6 py-5 text-white placeholder:text-slate-600 focus:border-orange-500/50 focus:bg-slate-950 outline-none transition-all"
          />
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-hide">
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/40 rounded-2xl border border-slate-800/50">
            <Filter className="w-3 h-3 text-slate-600" />
            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest mr-2 border-r border-slate-800 pr-3">Catégories</span>
            
            <CategoryPill 
              name="Tout" 
              active={categoryFilter === 'Tout'} 
              onClick={() => setCategoryFilter('Tout')} 
            />
            
            {categories.map(c => (
              <CategoryPill 
                key={c.id}
                name={c.name}
                active={categoryFilter === c.name}
                onClick={() => setCategoryFilter(c.name)}
                onDelete={userRole === 'manager' ? async () => {
                   if(window.confirm(`Supprimer la catégorie "${c.name}" ?`)) {
                     try {
                        await deleteDoc(doc(db, 'categories', c.id));
                        await notificationService.notifyManagers(
                          groupId!,
                          'Catégorie Supprimée',
                          `${auth.currentUser?.displayName} a supprimé la catégorie "${c.name}".`,
                          NotificationType.CATEGORY_DELETED,
                          'stock'
                        );
                        if(categoryFilter === c.name) setCategoryFilter('Tout');
                     } catch (e) {
                        handleFirestoreError(e, OperationType.DELETE, `categories/${c.id}`);
                     }
                   }
                } : undefined}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Grid Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        <AnimatePresence mode="popLayout">
          {filteredItems.map((item) => (
            <ItemCard 
              key={item.id} 
              item={item} 
              userRole={userRole}
              onView={() => {
                setSelectedItem(item);
                setIsDetailOpen(true);
              }}
              onEdit={() => {
                setSelectedItem(item);
                setIsModalOpen(true);
              }} 
            />
          ))}
        </AnimatePresence>

        {filteredItems.length === 0 && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="col-span-full py-32 flex flex-col items-center justify-center bg-slate-900/20 rounded-[40px] border-2 border-dashed border-slate-800/50"
          >
            <div className="w-20 h-20 bg-slate-800/50 rounded-full flex items-center justify-center mb-6">
              <Package className="w-10 h-10 text-slate-700" />
            </div>
            <h3 className="text-xl font-bold text-slate-400 mb-2">Aucun matériel trouvé</h3>
            <p className="text-slate-600 text-sm max-w-xs text-center leading-relaxed">
              Essayez de modifier votre recherche ou ajoutez un nouvel élément au stock.
            </p>
          </motion.div>
        )}
      </div>

      {/* Modals */}
      <ItemModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        onManageCategories={() => setIsCategoryModalOpen(true)}
        item={selectedItem}
        categories={categories}
        userRole={userRole}
        groupId={groupId || ''}
      />

      <ItemDetailModal
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        item={selectedItem}
        groupName={groupName}
        events={upcomingEvents}
        userRole={userRole}
        onEdit={() => {
          setIsDetailOpen(false);
          setIsModalOpen(true);
        }}
      />

      <CategoryModal 
        isOpen={isCategoryModalOpen} 
        onClose={() => setIsCategoryModalOpen(false)} 
        categories={categories}
      />

      {/* Hidden Labels Generator */}
      <div className="fixed -left-[10000px] top-0 pointer-events-none">
        <div ref={labelsGridRef} className="bg-white p-12 w-[1200px] grid grid-cols-3 gap-8">
          {items.map(item => (
            <div key={`label-grid-${item.id}`} className="bg-white p-8 flex flex-col items-center gap-6 border-[3px] border-slate-950 rounded-[40px]">
                <div className="text-center w-full">
                  <p className="text-[12px] font-black text-orange-600 uppercase tracking-[0.4em] mb-2">{groupName}</p>
                  <h4 className="text-2xl font-black text-slate-950 uppercase mb-1">{item.name}</h4>
                  <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">{item.category}</p>
                </div>
                <div className="bg-white p-3 border-2 border-slate-100 rounded-3xl shadow-sm">
                  <QRCodeSVG value={`${window.location.origin}?item=${item.id}`} size={160} />
                </div>
                <div className="text-center bg-slate-50 px-4 py-2 rounded-xl">
                   <p className="text-[10px] font-bold text-slate-900 uppercase font-mono tracking-widest">ID: {item.id.toUpperCase()}</p>
                </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// --- Sub-components ---

const ActionButton = ({ icon, onClick, title }: { icon: any, onClick: () => void, title: string }) => (
  <button
    onClick={onClick}
    className="p-3 bg-slate-900 border border-slate-800 rounded-xl text-slate-500 hover:text-orange-500 transition-all hover:bg-slate-850"
    title={title}
  >
    {React.cloneElement(icon, { className: 'w-5 h-5' })}
  </button>
);

const CategoryPill = ({ name, active, onClick, onDelete }: { name: string, active: boolean, onClick: () => void, onDelete?: () => void }) => (
  <div className="group relative shrink-0">
    <button
      onClick={onClick}
      className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
        active 
          ? 'bg-white text-slate-950 shadow-xl shadow-white/5' 
          : 'bg-slate-900/50 text-slate-500 hover:text-slate-300 hover:bg-slate-800'
      }`}
    >
      {name}
    </button>
    {onDelete && (
      <button
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
        className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-lg hover:bg-red-500 z-10"
      >
        <X className="w-3 h-3" />
      </button>
    )}
  </div>
);

const ItemCard = ({ item, onView, onEdit, userRole }: ItemCardProps) => {
  const isDefective = item.condition === 'defective';
  
  return (
    <motion.div 
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      onClick={onView}
      className="group relative bg-slate-900/40 border border-slate-800/80 rounded-[32px] p-7 cursor-pointer hover:bg-slate-800/40 hover:border-slate-700/80 transition-all duration-300"
    >
      <div className="flex justify-between items-start mb-5">
        <div className="space-y-1">
          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">{item.category}</span>
          <h3 className="text-xl font-bold text-white group-hover:text-orange-500 transition-all leading-tight">{item.name}</h3>
        </div>
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-[9px] font-black uppercase tracking-widest ${
          isDefective 
            ? 'bg-red-500/10 border-red-500/20 text-red-500' 
            : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
        }`}>
          <div className={`w-1.5 h-1.5 rounded-full ${isDefective ? 'bg-red-500 shadow-[0_0_8px_red]' : 'bg-emerald-500 shadow-[0_0_8px_green]'}`} />
          {isDefective ? 'Maintenance' : 'OK'}
        </div>
      </div>

      <p className="text-slate-500 text-sm line-clamp-2 mb-8 leading-relaxed font-medium">
        {item.description || "Aucune description spécifiée."}
      </p>

      <div className="flex items-center justify-between pt-5 border-t border-slate-800/40">
         <div className="flex items-center gap-2">
            {!item.isBorrowable && (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-red-950/20 border border-red-900/20 rounded-lg text-red-400 text-[9px] font-black uppercase tracking-widest">
                <Archive className="w-3 h-3" />
                Interdit au prêt
              </div>
            )}
         </div>
         {userRole === 'chef' && (
           <span className="text-[9px] font-black uppercase text-slate-700">Lecture seule</span>
         )}
         <button 
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="p-2.5 bg-slate-800/50 text-slate-500 hover:text-orange-500 hover:bg-orange-500/10 rounded-xl transition-all border border-transparent hover:border-orange-500/30"
         >
            <Edit2 className="w-4 h-4" />
         </button>
      </div>
    </motion.div>
  );
};

const ItemModal = ({ item, isOpen, onClose, onManageCategories, categories, userRole, groupId }: ItemModalProps) => {
  const [formData, setFormData] = useState<Partial<Item>>({
    name: '',
    category: '',
    description: '',
    condition: 'good',
    defectDescription: '',
    maintenanceSeverity: 1,
    isBorrowable: true
  });
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState<{message: string, type: 'error' | 'success'} | null>(null);

  const showNotification = (message: string, type: 'error' | 'success' = 'error') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  useEffect(() => {
    if (item) {
      setFormData({
        ...item,
        defectDescription: item.defectDescription || '',
        maintenanceSeverity: item.maintenanceSeverity || 1,
      });
    } else {
      setFormData({
        name: '',
        category: categories[0]?.name || '',
        description: '',
        condition: 'good',
        defectDescription: '',
        maintenanceSeverity: 1,
        isBorrowable: true
      });
    }
  }, [item, categories, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setLoading(true);

    try {
      const profileSnap = await getDoc(doc(db, 'userProfiles', auth.currentUser.uid));
      const profileData = profileSnap.data();
      const groupId = profileData?.groupId;

      if (!groupId) throw new Error("Groupe non identifié");

      const payload = {
        ...formData,
        groupId,
        updatedAt: serverTimestamp(),
        createdAt: item ? (item as any).createdAt : serverTimestamp(),
        ...(formData.condition === 'defective' ? {
          reportedBy: auth.currentUser.uid,
          reporterName: auth.currentUser.displayName || 'Un chef'
        } : {})
      };

      if (item) {
        await updateDoc(doc(db, 'items', item.id), payload);
        if (formData.condition === 'defective' && item.condition === 'good') {
          const eventsQuery = query(
            collection(db, 'events'),
            where('groupId', '==', groupId),
            where('status', '==', 'accepted'),
            where('endDate', '>=', Timestamp.now())
          );
          const eventsSnap = await getDocs(eventsQuery);
          let isNeededSoon = false;
          let affectedEvents: string[] = [];

          eventsSnap.docs.forEach(doc => {
            const eventData = doc.data();
            if (eventData.assignedItemIds?.includes(item.id)) {
              isNeededSoon = true;
              affectedEvents.push(eventData.title);
            }
          });

          if (isNeededSoon) {
             await notificationService.notifyManagers(
               groupId,
               'ALERTE : Matériel Critique',
               `"${formData.name}" est défectueux et REQUIS pour : ${affectedEvents.join(', ')}. Action Immédiate Requise !`,
               NotificationType.ITEM_DEFECTIVE,
               'maintenance'
             );
          } else if (userRole === 'chef') {
            await notificationService.notifyManagers(
              groupId,
              'Matériel Défectueux',
              `${auth.currentUser.displayName || 'Un chef'} a signalé un défaut sur "${formData.name}".`,
              NotificationType.ITEM_DEFECTIVE,
              'maintenance'
            );
          }
        }
      } else {
        await addDoc(collection(db, 'items'), payload);
        if (userRole === 'chef') {
           await notificationService.notifyManagers(
             groupId,
             'Nouveau Matériel',
             `${auth.currentUser.displayName || 'Un chef'} a ajouté "${formData.name}" au stock.`,
             NotificationType.ITEM_ADDED,
             'stock'
           );
        }
      }
      onClose();
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, 'items');
      showNotification("Erreur lors de l'enregistrement.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!item || !groupId) return;
    if (!window.confirm(`Supprimer définitivement "${item.name}" ?`)) return;
    setLoading(true);
    try {
      const itemName = item.name;
      await deleteDoc(doc(db, 'items', item.id));
      await notificationService.notifyManagers(
        groupId,
        'Matériel Supprimé',
        `${auth.currentUser?.displayName || 'Un utilisateur'} a supprimé "${itemName}" de l'inventaire.`,
        NotificationType.ITEM_DELETED,
        'stock'
      );
      showNotification("Matériel supprimé avec succès.", "success");
      setTimeout(onClose, 1000);
    } catch (error) {
       handleFirestoreError(error, OperationType.DELETE, `items/${item.id}`);
       showNotification("Erreur lors de la suppression.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <AnimatePresence>
        {notification && (
          <Toast message={notification.message} type={notification.type} onClose={() => setNotification(null)} />
        )}
      </AnimatePresence>
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }}
        onClick={onClose} 
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-xl" 
      />
      
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }} 
        animate={{ opacity: 1, scale: 1, y: 0 }} 
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-brand-card w-full max-w-4xl rounded-[44px] overflow-hidden relative border border-slate-800 shadow-2xl flex flex-col md:flex-row max-h-[90vh]"
      >
        <button 
          onClick={onClose}
          className="absolute top-8 right-8 p-3 hover:bg-slate-800 text-slate-500 hover:text-white rounded-2xl transition-all z-20 group"
        >
          <X className="w-8 h-8 transition-transform group-hover:rotate-90" />
        </button>

        {/* Sidebar */}
        <div className="w-full md:w-80 bg-slate-950/40 p-10 flex flex-col border-r border-slate-800/80">
          <div className="text-center mb-10">
            <div className="w-20 h-20 rounded-[28px] bg-orange-600 mx-auto mb-6 flex items-center justify-center shadow-2xl shadow-orange-950/40 border border-white/10">
              <Package className="w-10 h-10 text-white" />
            </div>
            <h2 className="text-2xl font-black text-white tracking-tight uppercase px-4">
              {item ? 'Mise à jour' : 'Acquisition'}
            </h2>
            <div className="flex items-center justify-center gap-2 mt-3">
              <div className="h-px w-4 bg-slate-800" />
              <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-600">Logistique</p>
              <div className="h-px w-4 bg-slate-800" />
            </div>
          </div>

          <div className="space-y-4 px-2">
            <div className="p-6 bg-slate-900/40 rounded-3xl border border-slate-800/50">
              <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                <Info className="w-3 h-3 text-orange-500" /> État Actuel
              </h4>
              <p className="text-[11px] font-bold text-slate-300 leading-relaxed italic">
                Saisissez les informations techniques précises du matériel pour assurer un suivi optimal du stock.
              </p>
            </div>
          </div>

          <div className="mt-auto pt-10">
            {item && userRole === 'manager' && (
              <button
                type="button"
                onClick={handleDelete}
                className="w-full h-14 mb-4 border border-red-950/50 text-red-500 hover:bg-red-500 hover:text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all group"
              >
                <Trash2 className="w-4 h-4 inline mr-2 group-hover:rotate-12 transition-transform" /> Supprimer l'article
              </button>
            )}
            <button
               onClick={onClose}
               className="w-full h-14 border border-slate-800 text-slate-500 hover:text-white hover:bg-slate-900 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all"
            >
               Abandonner
            </button>
          </div>
        </div>

        {/* Form Content */}
        <div className="flex-1 overflow-y-auto p-10 scrollbar-hide bg-slate-950/20">
          <form onSubmit={handleSubmit} className="space-y-8 animate-in fade-in duration-500">
            <div className="space-y-4 p-8 bg-slate-900/40 rounded-[40px] border border-slate-800 focus-within:border-orange-500/30 transition-all group">
              <label className="block text-[10px] uppercase tracking-[0.3em] font-black text-slate-500 px-1 italic">Désignation du Matériel</label>
              <input
                required
                disabled={userRole === 'chef' && item !== null}
                type="text"
                placeholder="Ex: Tente Patrouille 8p..."
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                className="w-full bg-transparent text-2xl font-black text-white outline-none placeholder:text-slate-800 disabled:opacity-50"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4 p-6 bg-slate-900/40 rounded-[32px] border border-slate-800 focus-within:border-orange-500/30 transition-all">
                <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest flex items-center gap-2 px-1">
                   <Archive className="w-3 h-3 text-orange-500" /> Catégorie
                </label>
                <div className="flex gap-2">
                  <select 
                    disabled={userRole === 'chef' && item !== null}
                    className="flex-1 bg-transparent text-white font-bold outline-none appearance-none disabled:opacity-50"
                    value={formData.category}
                    onChange={e => setFormData({...formData, category: e.target.value})}
                  >
                    {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                  {userRole === 'manager' && (
                    <button type="button" onClick={onManageCategories} className="p-2 hover:bg-slate-800 rounded-xl text-slate-500">
                      <Settings className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-4 p-6 bg-slate-900/40 rounded-[32px] border border-slate-800 focus-within:border-orange-500/30 transition-all">
                <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest flex items-center gap-2 px-1">
                   <Wrench className="w-3 h-3 text-orange-500" /> Condition
                </label>
                <select 
                  className="w-full bg-transparent text-white font-bold outline-none"
                  value={formData.condition}
                  onChange={e => setFormData({...formData, condition: e.target.value as ItemCondition})}
                >
                  <option value="good">Opérationnel</option>
                  <option value="defective">Maintenance Requise</option>
                </select>
              </div>
            </div>

            <div className="space-y-4 p-8 bg-slate-900/40 rounded-[40px] border border-slate-800 focus-within:border-orange-500/30 transition-all group">
              <label className="block text-[10px] uppercase tracking-[0.3em] font-black text-slate-500 px-1 italic">Description Technique</label>
              <textarea
                disabled={userRole === 'chef' && item !== null}
                placeholder="Spécifications, dimensions, contenu d'une malle..."
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
                className="w-full bg-transparent text-sm font-medium text-slate-300 outline-none placeholder:text-slate-800 resize-none h-32 disabled:opacity-50"
              />
            </div>

            {formData.condition === 'defective' && (
               <motion.div 
                 initial={{ opacity: 0, y: 10 }} 
                 animate={{ opacity: 1, y: 0 }} 
                 className="space-y-6 pt-4 animate-in slide-in-from-top-4"
               >
                 <div className="bg-red-500/5 border border-red-500/20 p-8 rounded-[40px] space-y-6">
                    <div className="flex items-center gap-2 text-red-500">
                      <AlertTriangle className="w-5 h-5" />
                      <h4 className="text-[10px] font-black uppercase tracking-widest">Rapport d'Anomalie</h4>
                    </div>
                    <textarea
                      placeholder="Décrivez précisément le dommage ou le dysfonctionnement..."
                      value={formData.defectDescription}
                      onChange={e => setFormData({...formData, defectDescription: e.target.value})}
                      className="w-full bg-slate-950/40 border border-red-950/30 rounded-2xl p-4 text-xs font-medium text-red-200 outline-none focus:border-red-500/50"
                    />
                    <div className="space-y-3">
                      <div className="flex justify-between items-center px-1">
                        <label className="text-[9px] font-black uppercase text-red-500 tracking-widest">Gravité (1-5)</label>
                        <span className="text-[10px] font-black text-red-500">{formData.maintenanceSeverity === 5 ? 'CRITIQUE' : formData.maintenanceSeverity}</span>
                      </div>
                      <input 
                        type="range" min="1" max="5" step="1"
                        value={formData.maintenanceSeverity}
                        onChange={e => setFormData({...formData, maintenanceSeverity: parseInt(e.target.value)})}
                        className="w-full accent-red-500"
                      />
                    </div>
                 </div>
               </motion.div>
            )}

            <div className="flex items-center gap-4 px-8 py-6 bg-slate-900/40 rounded-[32px] border border-slate-800">
              <div 
                onClick={() => userRole === 'manager' && setFormData({...formData, isBorrowable: !formData.isBorrowable})}
                className={`w-14 h-8 rounded-full relative transition-all ${userRole === 'manager' ? 'cursor-pointer' : 'opacity-50'} ${formData.isBorrowable ? 'bg-emerald-500' : 'bg-slate-800'}`}
              >
                <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-all ${formData.isBorrowable ? 'left-7' : 'left-1'}`} />
              </div>
              <div className="flex-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-white block">Autorisation de prêt</span>
                <span className="text-[9px] font-medium text-slate-500">Permet aux chefs d'autres unités de réserver ce matériel</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-20 bg-white hover:bg-orange-500 text-slate-950 hover:text-white font-black uppercase tracking-[0.3em] rounded-[32px] transition-all shadow-2xl shadow-black/40 ring-4 ring-black/10 mt-12 mb-4 group"
            >
              <span className="flex items-center justify-center gap-3">
                {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Package className="w-6 h-6 group-hover:rotate-12 transition-transform" />}
                {loading ? 'Finalisation...' : (item ? 'Mettre à jour l\'inventaire' : 'Inscrire au registre')}
              </span>
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
};

const ItemDetailModal = ({ item, isOpen, onClose, onEdit, groupName, events, userRole }: ItemDetailModalProps) => {
  const detailRef = useRef<HTMLDivElement>(null);
  const [isAssigning, setIsAssigning] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [notification, setNotification] = useState<{message: string, type: 'error' | 'success'} | null>(null);
  const [history, setHistory] = useState<ScoutEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const showNotification = (message: string, type: 'error' | 'success' = 'error') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  useEffect(() => {
    if (item && isOpen) {
      const fetchHistory = async () => {
        setHistoryLoading(true);
        try {
          const q = query(
            collection(db, 'events'),
            where('assignedItemIds', 'array-contains', item.id),
            orderBy('startDate', 'desc')
          );
          const snap = await getDocs(q);
          setHistory(snap.docs.map(d => ({ id: d.id, ...d.data() } as ScoutEvent)));
        } catch (e) {
          console.error("Error fetching item history:", e);
        } finally {
          setHistoryLoading(false);
        }
      };
      fetchHistory();
    }
  }, [item, isOpen]);

  const handleDownloadLabel = async () => {
    if (!detailRef.current || !item) return;
    try {
      const dataUrl = await toPng(detailRef.current, { cacheBust: true, quality: 1, pixelRatio: 2 });
      const link = document.createElement('a');
      link.download = `Etiquette_${item.name.replace(/\s+/g, '_')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Download failed', err);
      showNotification("Erreur lors du téléchargement.");
    }
  };

  const handleAssign = async () => {
    if (!selectedEventId || !item) return;
    setIsAssigning(true);
    try {
      if (item.condition === 'defective') {
        showNotification("Action impossible : Ce matériel est en maintenance.");
        setIsAssigning(false);
        return;
      }

      const event = events.find(e => e.id === selectedEventId);
      if (event) {
        const itemStart = startOfDay(event.startDate instanceof Date ? event.startDate : (event.startDate as any).toDate()).getTime();
        const itemEnd = endOfDay(event.endDate instanceof Date ? event.endDate : (event.endDate as any).toDate()).getTime();

        const conflict = events.find(e => {
          if (e.id === event.id) return false;
          if (e.status !== 'accepted') return false;
          if (!e.assignedItemIds?.includes(item.id)) return false;

          const eStart = startOfDay(e.startDate instanceof Date ? e.startDate : (e.startDate as any).toDate()).getTime();
          const eEnd = endOfDay(e.endDate instanceof Date ? e.endDate : (e.endDate as any).toDate()).getTime();

          return (itemStart <= eEnd && itemEnd >= eStart);
        });

        if (conflict) {
          showNotification(`Conflit : Matériel déjà réservé pour "${conflict.title}".`);
          setIsAssigning(false);
          return;
        }

        const itemIds = event.assignedItemIds || [];
        if (!itemIds.includes(item.id)) {
           await updateDoc(doc(db, 'events', event.id), {
             assignedItemIds: [...itemIds, item.id],
             updatedAt: serverTimestamp()
           });
           showNotification(`Succès : Matériel rattaché à "${event.title}"`, 'success');
        } else {
           showNotification("Ce matériel est déjà rattaché à cet événement.");
        }
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `events/${selectedEventId}`);
      showNotification("Erreur lors de l'assignation.");
    } finally {
      setIsAssigning(false);
      setSelectedEventId('');
    }
  };

  if (!item || !isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <AnimatePresence>
        {notification && (
          <Toast message={notification.message} type={notification.type} onClose={() => setNotification(null)} />
        )}
      </AnimatePresence>
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }}
        onClick={onClose} 
        className="absolute inset-0 bg-slate-950/90 backdrop-blur-2xl" 
      />
      
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 30 }} 
        animate={{ opacity: 1, scale: 1, y: 0 }} 
        exit={{ opacity: 0, scale: 0.95, y: 30 }}
        className="bg-brand-card w-full max-w-5xl rounded-[56px] overflow-hidden relative border border-slate-800 shadow-[0_32px_128px_-12px_rgba(0,0,0,0.8)] flex flex-col md:flex-row max-h-[90vh]"
      >
        <button 
          onClick={onClose}
          className="absolute top-8 right-8 p-3 hover:bg-slate-800 text-slate-500 hover:text-white rounded-2xl transition-all z-20 group"
        >
          <X className="w-8 h-8 transition-transform group-hover:rotate-90" />
        </button>

         {/* Identity Panel (The Equipment Label) */}
         <div className="w-full md:w-[380px] bg-white p-12 flex flex-col items-center justify-center gap-12 relative" ref={detailRef}>
            <div className="absolute top-8 left-8 flex items-center gap-2 px-3 py-1 bg-slate-950/5 rounded-full border border-slate-950/10">
               <div className="w-1.5 h-1.5 rounded-full bg-orange-600 animate-pulse" />
               <span className="text-[8px] font-black uppercase text-slate-950 tracking-[0.2em]">Authentifié</span>
            </div>

            <div className="text-center space-y-3 w-full">
               <div className="flex items-center justify-center gap-3 mb-6">
                 <div className="h-px flex-1 bg-slate-200" />
                 <p className="text-[10px] font-black text-orange-600 uppercase tracking-[0.5em]">{groupName}</p>
                 <div className="h-px flex-1 bg-slate-200" />
               </div>
               <h2 className="text-4xl font-black text-slate-950 tracking-tighter uppercase leading-[0.8]">{item.name}</h2>
               <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] italic mt-4">{item.category}</p>
            </div>

            <div className="p-6 bg-white border-2 border-slate-200 rounded-[48px] shadow-2xl shadow-slate-200/50 group hover:scale-[1.02] transition-transform duration-500">
               <QRCodeSVG value={`${window.location.origin}?item=${item.id}`} size={220} />
            </div>

            <div className="text-center w-full space-y-4">
               <div className="inline-flex flex-col gap-1 items-center px-8 py-3 bg-slate-950 rounded-[20px] shadow-xl text-white">
                  <span className="text-[8px] font-black uppercase tracking-[0.4em] text-slate-500">Référence Registre</span>
                  <p className="text-xs font-black uppercase font-mono tracking-[0.2em]">{item.id.toUpperCase()}</p>
               </div>
               <p className="text-[8px] font-black text-slate-300 uppercase tracking-widest leading-loose">
                  Ce sceau garantit l'appartenance de ce matériel<br/>au patrimoine logistique du mouvement.
               </p>
            </div>
         </div>

         {/* Content & Intelligence Panel */}
         <div className="flex-1 p-12 overflow-y-auto custom-scrollbar space-y-10 bg-slate-950/20">
            <div className="space-y-6">
               <div className="flex flex-wrap items-center gap-3">
                  <div className={`flex items-center gap-3 px-6 py-3 rounded-2xl border text-[10px] font-black uppercase tracking-[0.2em] shadow-lg ${
                    item.condition === 'good' 
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500 shadow-emerald-500/5' 
                      : 'bg-red-500/10 border-red-500/30 text-red-500 shadow-red-500/5'
                  }`}>
                    <div className={`w-2 h-2 rounded-full ${item.condition === 'good' ? 'bg-emerald-500' : 'bg-red-500'} animate-pulse`} />
                    {item.condition === 'good' ? 'Opérationnel / Prêt pour Mission' : 'Hors Service / Maintenance'}
                  </div>
                  {item.isBorrowable && (
                    <div className="flex items-center gap-3 px-6 py-3 rounded-2xl bg-slate-900 border border-slate-800 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 shadow-lg shadow-black/20">
                       <Archive className="w-4 h-4 text-slate-600" /> Accessible au Prêt Unité
                    </div>
                  )}
               </div>

               <div className="p-8 bg-slate-900/40 rounded-[40px] border border-slate-800/80 group hover:border-slate-700/80 transition-colors">
                  <h3 className="text-4xl font-black text-white tracking-tight mb-4">{item.name}</h3>
                  <p className="text-slate-400 text-lg leading-relaxed font-medium">
                     {item.description || "Aucune fiche technique détaillée n'est disponible pour ce matériel."}
                  </p>
               </div>

               {item.condition === 'defective' && (
                 <motion.div 
                   initial={{ opacity: 0, x: 20 }} 
                   animate={{ opacity: 1, x: 0 }} 
                   className="p-8 bg-red-950/20 border border-red-500/30 rounded-[40px] space-y-4"
                 >
                   <div className="flex items-center gap-3 text-red-500">
                     <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center">
                        <AlertTriangle className="w-5 h-5" />
                     </div>
                     <div>
                       <h4 className="text-[11px] font-black uppercase tracking-[0.2em]">Rapport d'Avarie Critique</h4>
                       <p className="text-[9px] font-black uppercase text-red-500/60 mt-0.5">Gravité de l'intervention : {item.maintenanceSeverity || 1}/5</p>
                     </div>
                   </div>
                   <p className="text-sm text-red-100/70 font-medium leading-relaxed italic bg-red-950/40 p-4 rounded-2xl border border-red-500/10">
                     "{item.defectDescription || "Dysfonctionnement majeur signalé sans descriptif spécifique."}"
                   </p>
                   <div className="flex items-center justify-between pt-2">
                     <span className="text-[9px] font-black uppercase text-slate-600 tracking-widest pl-2">Signalement par {item.reporterName || 'Responsable Registre'}</span>
                     <Wrench className="w-4 h-4 text-red-500 group-hover:rotate-45 transition-transform" />
                   </div>
                 </motion.div>
               )}
            </div>

            {/* Combined Data Bento Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
               {/* History Section */}
               <div className="bg-slate-900/50 p-8 rounded-[44px] border border-slate-800/60 flex flex-col h-[400px]">
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center">
                         <FileText className="w-5 h-5 text-slate-600" />
                      </div>
                      <h4 className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Historique Déploiement</h4>
                    </div>
                    <span className="text-[9px] font-black text-slate-500 bg-slate-950 px-3 py-1 rounded-full">{history.length} Opération(s)</span>
                  </div>

                  <div className="flex-1 space-y-3 overflow-y-auto custom-scrollbar pr-2 pb-2">
                    {historyLoading ? (
                      <div className="flex items-center justify-center h-full opacity-50">
                        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                      </div>
                    ) : history.length > 0 ? (
                      history.map((evt) => (
                        <div key={evt.id} className="group flex items-center justify-between p-5 bg-slate-950/40 border border-slate-800/40 rounded-[28px] hover:border-slate-600 hover:scale-[1.02] transition-all duration-300">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-[14px] bg-slate-900 flex items-center justify-center text-xs font-black text-slate-500 group-hover:text-orange-500 transition-colors">
                               {format(evt.startDate instanceof Date ? evt.startDate : (evt.startDate as any).toDate(), 'dd')}
                            </div>
                            <div>
                              <p className="text-xs font-black text-white uppercase tracking-tight line-clamp-1">{evt.title}</p>
                              <p className="text-[9px] font-black text-slate-600 uppercase mt-0.5">{format(evt.startDate instanceof Date ? evt.startDate : (evt.startDate as any).toDate(), 'MMMM yyyy', { locale: fr })}</p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-800 group-hover:text-orange-500 transition-colors" />
                        </div>
                      ))
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center p-8 bg-slate-950/20 rounded-[32px] border border-dashed border-slate-800/40">
                        <Archive className="w-10 h-10 text-slate-800 mb-4" />
                        <h5 className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Registre Vierge</h5>
                        <p className="text-[9px] text-slate-700 font-bold mt-2">Aucune participation opérationnelle enregistrée pour ce lot.</p>
                      </div>
                    )}
                  </div>
               </div>

               {/* Right Bento Column: Context & Actions */}
               <div className="space-y-6">
                  {/* Quick Action: Assign */}
                  <div className="bg-slate-900/50 p-8 rounded-[44px] border border-slate-800/60 space-y-6">
                     <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-orange-600/10 flex items-center justify-center">
                           <Calendar className="w-5 h-5 text-orange-500" />
                        </div>
                        <h4 className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Rattacher à une Mission</h4>
                     </div>
                     <div className="space-y-4">
                        <div className="relative group">
                          <select 
                            value={selectedEventId}
                            onChange={e => setSelectedEventId(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 rounded-[20px] px-6 py-4 text-white outline-none focus:border-orange-500 transition-all text-sm font-black uppercase tracking-tight appearance-none cursor-pointer"
                          >
                             <option value="">Sélectionner l'Opération...</option>
                             {events.map(e => (
                               <option key={e.id} value={e.id}>{e.title} ({format(e.startDate instanceof Date ? e.startDate : (e.startDate as any).toDate(), 'dd MMM', {locale: fr})})</option>
                             ))}
                          </select>
                          <ChevronRight className="absolute right-6 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600 rotate-90 pointer-events-none" />
                        </div>
                        <button 
                          onClick={handleAssign}
                          disabled={!selectedEventId || isAssigning}
                          className="w-full py-5 bg-white text-slate-950 rounded-[20px] font-black text-[10px] uppercase tracking-[0.3em] hover:bg-orange-500 hover:text-white transition-all disabled:opacity-30 disabled:grayscale shadow-xl shadow-black/20 group"
                        >
                           {isAssigning ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'Sceller l\'Assignation'}
                        </button>
                     </div>
                  </div>

                  {/* Utility Grid */}
                  <div className="grid grid-cols-2 gap-4">
                     <button onClick={onEdit} className="p-6 bg-slate-900 text-white rounded-[32px] font-black text-[9px] uppercase tracking-[0.2em] border border-slate-800 hover:border-slate-600 hover:bg-slate-850 transition-all flex flex-col items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center">
                           <Edit2 className="w-4 h-4 text-slate-500" />
                        </div>
                        {userRole === 'chef' ? 'Rapport Avarie' : 'Mise à Jour'}
                     </button>
                     <button onClick={handleDownloadLabel} className="p-6 bg-orange-600 text-white rounded-[32px] font-black text-[9px] uppercase tracking-[0.2em] hover:bg-orange-500 transition-all shadow-2xl shadow-orange-950/30 flex flex-col items-center gap-3 group">
                        <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                           <Download className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
                        </div>
                        Sceau Physique
                     </button>
                  </div>
               </div>
            </div>
            
            <button 
              onClick={onClose} 
              className="w-full text-center py-4 text-[9px] font-black uppercase text-slate-700 hover:text-slate-500 tracking-[0.4em] transition-all"
            >
              Quitter la Fiche de Registre
            </button>
         </div>
      </motion.div>
    </div>
  );
};


const CategoryModal = ({ isOpen, onClose, categories }: CategoryModalProps) => {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!name.trim() || !auth.currentUser) return;
    setLoading(true);
    try {
      const profile = await getDoc(doc(db, 'userProfiles', auth.currentUser.uid));
      const groupId = profile.data()?.groupId;
      if(!groupId) throw new Error("Accès refusé");

      await addDoc(collection(db, 'categories'), {
        name: name.trim(),
        groupId,
        createdAt: serverTimestamp()
      });

      await notificationService.notifyManagers(
        groupId,
        'Nouvelle Catégorie',
        `${auth.currentUser?.displayName} a créé la catégorie "${name.trim()}".`,
        NotificationType.CATEGORY_ADDED,
        'stock'
      );

      setName('');
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, 'categories');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, catName: string) => {
     if(!window.confirm(`Supprimer la catégorie "${catName}" ?`)) return;
     try {
       const profile = await getDoc(doc(db, 'userProfiles', auth.currentUser!.uid));
       const groupId = profile.data()?.groupId;

       await deleteDoc(doc(db, 'categories', id));

       if (groupId) {
         await notificationService.notifyManagers(
           groupId,
           'Catégorie Supprimée',
           `${auth.currentUser?.displayName} a supprimé la catégorie "${catName}".`,
           NotificationType.CATEGORY_DELETED,
           'stock'
         );
       }
     } catch (e) {
       handleFirestoreError(e, OperationType.DELETE, `categories/${id}`);
     }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-slate-950/80 backdrop-blur-xl" />
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} className="bg-brand-card w-full max-w-md rounded-[40px] p-10 relative border border-slate-800 shadow-2xl">
            <button onClick={onClose} className="absolute top-6 right-6 text-slate-500 hover:text-white transition-colors"><X className="w-6 h-6" /></button>
            
            <h2 className="text-2xl font-black text-white mb-8 tracking-tight">Liste des Catégories</h2>
            
            <form onSubmit={handleAdd} className="flex gap-2 mb-8">
               <input 
                 value={name}
                 onChange={e => setName(e.target.value)}
                 placeholder="Cuvée, Tentes, Cuisine..."
                 className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white text-sm outline-none focus:border-orange-500 transition-all"
               />
               <button disabled={loading} type="submit" className="w-14 bg-white text-slate-950 rounded-2xl flex items-center justify-center hover:bg-orange-500 hover:text-white transition-all">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-6 h-6" />}
               </button>
            </form>

            <div className="space-y-3 max-h-[40vh] overflow-y-auto scrollbar-hide">
               {categories.map(c => (
                 <div key={c.id} className="group flex items-center justify-between p-4 bg-slate-900/50 border border-slate-800 rounded-2xl hover:border-slate-700 transition-all">
                    <span className="text-sm font-bold text-slate-200">{c.name}</span>
                    <button onClick={() => handleDelete(c.id, c.name)} className="p-2 text-slate-600 hover:text-red-500 transition-colors">
                       <Trash2 className="w-4 h-4" />
                    </button>
                 </div>
               ))}
               {categories.length === 0 && <p className="text-center text-slate-600 text-[10px] font-black uppercase py-10 tracking-widest">Aucune catégorie</p>}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
