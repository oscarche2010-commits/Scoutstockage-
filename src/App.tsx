import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Calendar, 
  Wrench, 
  QrCode, 
  LogOut, 
  Menu, 
  X,
  User as UserIcon,
  Search,
  Home,
  FileBarChart,
  HelpCircle,
  MousePointer2,
  Book,
  XCircle
} from 'lucide-react';
import { Joyride as JoyrideComponent, Step } from 'react-joyride';
const Joyride = JoyrideComponent as any;
import { auth } from './lib/firebase';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  User,
  updateProfile,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword
} from 'firebase/auth';
import { 
  doc, 
  onSnapshot,
  getDoc,
  setDoc,
  query,
  collection,
  where,
  getDocs,
  serverTimestamp,
  updateDoc,
  addDoc,
  Timestamp
} from 'firebase/firestore';
import { db } from './lib/firebase';
import { handleFirestoreError, OperationType } from './lib/firestoreUtils';
import { notificationService, NotificationType } from './services/notificationService';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { StockView } from './components/views/StockView';
import { CalendarView } from './components/views/CalendarView';
import { MaintenanceView } from './components/views/MaintenanceView';
import { ScannerView } from './components/views/ScannerView';
import { HomeView } from './components/views/HomeView';
import { SettingsView } from './components/views/SettingsView';

import { Logo } from './components/ui/Logo';
import { NotificationBell } from './components/ui/NotificationBell';
import { OnboardingWizard } from './components/ui/OnboardingWizard';
import { HelpOverlay } from './components/ui/HelpOverlay';

type ViewType = 'home' | 'stock' | 'calendar' | 'maintenance' | 'scanner' | 'settings';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<ViewType>('home');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [runTour, setRunTour] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [showHelpMenu, setShowHelpMenu] = useState(false);

  const getTourSteps = (view: ViewType): Step[] => {
    const baseSteps: Step[] = [
      {
        target: '.nav-home',
        content: 'Le Tableau de Bord vous donne une vue d\'ensemble de l\'activité. Idéal pour voir ce qui sort aujourd\'hui et la santé globale de votre stock.',
        placement: 'right'
      },
      {
        target: '.nav-stock',
        content: 'Dans l\'Inventaire, vous pouvez ajouter du matériel, gérer les catégories et imprimer des étiquettes QR.',
        placement: 'right'
      },
      {
        target: '.nav-calendar',
        content: 'Le Calendrier sert à réserver du matériel pour vos sorties. Cliquez sur une date pour créer un événement.',
        placement: 'right'
      },
      {
        target: '.nav-scanner',
        content: 'Utilisez le Scanner pour identifier un objet instantanément via son code QR.',
        placement: 'right'
      },
      {
        target: '.notification-bell',
        content: 'Les Notifications vous alertent en cas de matériel défectueux ou de validation de sortie.',
        placement: 'left'
      }
    ];

    const viewSteps: Record<string, Step[]> = {
      home: [
        {
          target: '.stats-grid',
          content: 'Voici vos indicateurs clés. Le taux de santé indique quel pourcentage de votre matériel est en bon état.',
        },
        {
          target: '.recent-activities',
          content: 'Ici s\'affichent les derniers mouvements : ajouts, réparations ou réservations.',
        }
      ],
      stock: [
        {
          target: '.add-item-btn',
          content: 'Cliquez ici pour ajouter un nouvel équipement. Vous devrez renseigner son nom, sa catégorie et son état initial.',
        },
        {
          target: '.filter-controls',
          content: 'Utilisez ces filtres pour trouver rapidement du matériel par catégorie ou par état (bon/défectueux).',
        },
        {
          target: '.item-card-0',
          content: 'Chaque carte affiche l\'unité qui possède l\'objet et son code QR unique.',
        }
      ],
      calendar: [
        {
          target: '.new-event-btn',
          content: 'Planifiez une nouvelle sortie. Vous pourrez y lier du matériel spécifique qui sera alors "réservé" pour ces dates.',
        },
        {
          target: '.calendar-grid',
          content: 'Cliquez directement sur une case du calendrier pour initier une réservation rapide.',
        }
      ],
      maintenance: [
        {
          target: '.maintenance-list',
          content: 'Ici apparaissent tous les objets marqués comme "Défectueux" par les chefs.',
        },
        {
          target: '.repair-action',
          content: 'En tant que responsable, vous pouvez valider une réparation pour remettre l\'objet en circulation.',
        }
      ],
      scanner: [
        {
          target: '.scanner-mode-toggle',
          content: 'Basculez entre le mode Caméra (pour les QR codes) et le mode Manuel (pour saisir l\'ID au clavier).',
        },
        {
          target: '.scanner-hud',
          content: 'Alignez le QR code dans le cadre pour une détection automatique instantanée.',
        }
      ],
      settings: [
        {
           target: '.group-identity',
           content: 'Modifiez ici le nom du groupe, le territoire et le département.',
        },
        {
           target: '.unit-management',
           content: 'Gérez vos unités (Farfadets, Louveteaux, etc.) et personnalisez leurs couleurs.',
        },
        {
           target: '.access-code-box',
           content: 'C\'est ici que se trouve le code d\'accès pour vos chefs. Vous pouvez le régénérer en cas de besoin.',
        }
      ]
    };

    return [...baseSteps, ...(viewSteps[view] || [])];
  };

  const tourSteps = getTourSteps(activeView);
  
  // Auth State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Profile Setup State
  const [setupRole, setSetupRole] = useState<'manager' | 'chef'>('manager');
  const [setupName, setSetupName] = useState(auth.currentUser?.displayName || '');
  const [groupName, setGroupName] = useState('');
  const [department, setDepartment] = useState('');
  const [memberCount, setMemberCount] = useState<number>(0);
  const [territory, setTerritory] = useState('');
  const [address, setAddress] = useState('');
  const [coordinates, setCoordinates] = useState<{lat: number, lng: number} | null>(null);
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [accessCode, setAccessCode] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [settingUp, setSettingUp] = useState(false);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      
      // Cleanup previous profile listener if any
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (u) {
        // Fetch profile
        unsubProfile = onSnapshot(doc(db, 'userProfiles', u.uid), (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            setProfile(data);

            // Seeder for achille@gmail.com
            if (u.email === 'achille@gmail.com') {
              const gid = data.groupId;
              const seedData = async () => {
                try {
                  const existingItems = await getDocs(query(collection(db, 'items'), where('groupId', '==', gid)));
                  if (existingItems.size < 5) {
                    const itemsToSeed = [
                      { name: "Tente 8 places", category: "Tentes", description: "Grande tente familiale en coton, complète." },
                      { name: "Réchaud 2 feux", category: "Cuisine", description: "Réchaud gaz butane avec détendeur." },
                      { name: "Malle cuisine 1", category: "Cuisine", description: "Contient casseroles, poêles et couverts pour 10 pers." },
                      { name: "Trousse de secours Expert", category: "Sécurité", description: "Format sac à dos, complète avec oxygène." },
                      { name: "Scie à bûches 60cm", category: "Exploration", description: "Lame affûtée, avec protection." },
                      { name: "Table pliante alu", category: "Cuisine", description: "Légère et robuste pour 6 personnes." },
                      { name: "Lanterne gaz", category: "Exploration", description: "Avec manchon et verre de rechange." },
                      { name: "Boussole Silva Range", category: "Exploration", description: "Précision chirurgicale pour azimut." },
                      { name: "Double Hache de camp", category: "Exploration", description: "Idéale pour le bois de chauffage." },
                      { name: "Kit de balisage (50m)", category: "Sécurité", description: "Ruban rouge/blanc avec piquets." },
                      { name: "Marmite 20L", category: "Cuisine", description: "Inox alimentaire, couvercle fourni." },
                      { name: "Mat de pavillon (3m)", category: "Exploration", description: "Démontable en 3 parties." },
                      { name: "Sac à dos 70L", category: "Exploration", description: "Modèle Raid, très bon état." },
                      { name: "Jumelles 10x50", category: "Exploration", description: "Observation nocturne et diurne." },
                      { name: "Bâche 4x6m", category: "Tentes", description: "Imperméable, œillets renforcés." }
                    ];
                    for (const item of itemsToSeed) {
                      const itemData = {
                        ...item,
                        groupId: gid,
                        condition: 'good',
                        isBorrowable: true,
                        status: 'available',
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                      };
                      try {
                        await addDoc(collection(db, 'items'), itemData);
                      } catch (err) {
                        handleFirestoreError(err, OperationType.CREATE, 'items');
                      }
                    }
                  }
                } catch (e: any) {
                  console.error("Seed error:", e);
                  // Extract error message if it's already a stringified JSON from handleFirestoreError
                  try {
                    const parsed = JSON.parse(e.message);
                    if (parsed.error) console.error("Detailed Permission Error:", parsed);
                  } catch {}
                }
              };
              seedData();
            }
          } else {
            setProfile(null);
          }
          setLoading(false);
        }, (error) => {
          // Only report if still signed in to avoid reporting permission errors during logout
          if (auth.currentUser) {
            handleFirestoreError(error, OperationType.GET, `userProfiles/${u.uid}`);
          }
          setLoading(false);
        });
        
        // Deep link logic
        const params = new URLSearchParams(window.location.search);
        const itemId = params.get('item');
        if (itemId) {
          setActiveView('stock');
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('deepLinkItem', { detail: itemId }));
          }, 500);
        }
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  const handleProfileSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSetupError(null);
    setSettingUp(true);

    try {
      // Update Display Name if needed
      if (setupName && setupName !== user.displayName) {
        await updateProfile(user, { displayName: setupName });
      }

      if (setupRole === 'manager') {
        if (!setupName) throw new Error("Veuillez entrer votre nom.");
        if (!groupName || groupName.length < 3) throw new Error("Le nom du groupe doit faire au moins 3 caractères.");
        if (!department || department.length < 2) throw new Error("Le département doit comporter au moins 2 chiffres.");

        const cleanName = groupName.trim();
        const code = (cleanName.substring(0, 3).toUpperCase() + department.substring(0, 2)).replace(/[^A-Z0-9]/g, 'X');
        
        const groupId = user.uid; // Manager's UID is the group identity for now
        
        // Create Group
        await setDoc(doc(db, 'groups', groupId), {
          name: cleanName,
          accessCode: code,
          managerId: user.uid,
          department: department,
          memberCount,
          territory,
          address,
          coordinates,
          units: [
            { name: "Farfadets", color: "#84cc16" },
            { name: "Louveteaux-Jeannettes", color: "#f97316" },
            { name: "Scouts-Guides", color: "#3b82f6" },
            { name: "Pionniers-Caravelles", color: "#ef4444" },
            { name: "Compagnons", color: "#166534" }
          ],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        // Create User Profile
        await setDoc(doc(db, 'userProfiles', user.uid), {
          id: user.uid,
          role: 'manager',
          groupId: groupId,
          groupName: cleanName,
          updatedAt: serverTimestamp()
        });

        await notificationService.send({
          userId: user.uid,
          groupId: groupId,
          title: 'Bienvenue sur ScoutStock !',
          message: 'Votre groupe est prêt. Vous pouvez commencer à ajouter du matériel.',
          type: NotificationType.INFO,
          link: 'stock'
        });

      } else {
        // Chef: Join via Access Code
        if (!accessCode) throw new Error("Veuillez entrer le code d'accès.");
        
        const q = query(collection(db, 'groups'), where('accessCode', '==', accessCode.toUpperCase()));
        const querySnap = await getDocs(q);
        
        if (querySnap.empty) {
          throw new Error("Code d'accès invalide. Vérifiez auprès de votre responsable matériel.");
        }

        const groupDoc = querySnap.docs[0];
        const groupData = groupDoc.data();

        await setDoc(doc(db, 'userProfiles', user.uid), {
          id: user.uid,
          role: 'chef',
          groupId: groupDoc.id,
          groupName: groupData.name,
          updatedAt: serverTimestamp()
        });

        await notificationService.notifyManagers(
          groupDoc.id,
          'Nouveau Membre',
          `${user.displayName || 'Un chef'} a rejoint le groupe "${groupData.name}".`,
          NotificationType.INFO,
          'settings'
        );

        await notificationService.send({
          userId: user.uid,
          groupId: groupDoc.id,
          title: 'Bienvenue !',
          message: `Vous avez rejoint le groupe "${groupData.name}".`,
          type: NotificationType.INFO,
          link: 'home'
        });
      }
    } catch (err: any) {
      setSetupError(err.message);
    } finally {
      setSettingUp(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error("Login failed", error);
      if (error.code === 'auth/popup-closed-by-user') return;
      setAuthError("Échec de la connexion avec Google. " + (error.message || ""));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (error: any) {
      console.error("Email auth failed", error);
      if (error.code === 'auth/user-not-found') setAuthError("Utilisateur non trouvé.");
      else if (error.code === 'auth/wrong-password') setAuthError("Mot de passe incorrect.");
      else if (error.code === 'auth/invalid-credential') setAuthError("Identifiants invalides (E-mail ou mot de passe incorrect).");
      else if (error.code === 'auth/email-already-in-use') setAuthError("Cet e-mail est déjà utilisé. Essayez de vous connecter.");
      else if (error.code === 'auth/weak-password') setAuthError("Le mot de passe est trop faible (6 caractères min).");
      else if (error.code === 'auth/invalid-email') setAuthError("Adresse e-mail invalide.");
      else if (error.code === 'auth/operation-not-allowed') {
        setAuthError("L'inscription par e-mail n'est pas activée. Veuillez l'activer dans la console Firebase (Authentification > Sign-in method).");
      }
      else setAuthError("Erreur: " + (error.message || "Une erreur est survenue."));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => signOut(auth);

  const [publicItemId, setPublicItemId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const itemId = params.get('item');
    if (itemId) {
      setPublicItemId(itemId);
    }
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-bg">
        <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin shadow-[0_0_15px_rgba(234,88,12,0.2)]"></div>
      </div>
    );
  }

  if (publicItemId && !user) {
    return <PublicItemSheet itemId={publicItemId} onBack={() => {
      const url = new URL(window.location.href);
      url.searchParams.delete('item');
      window.history.replaceState({}, '', url.toString());
      setPublicItemId(null);
    }} />;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-brand-bg p-4 selection:bg-orange-500/30">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-brand-card border border-slate-800 p-8 rounded-3xl shadow-2xl max-w-md w-full text-center relative overflow-hidden"
        >
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-orange-600 via-orange-400 to-orange-600"></div>
          <div className="w-20 h-20 bg-orange-600/10 border border-orange-500/20 rounded-[2rem] flex items-center justify-center mx-auto mb-8 shadow-[0_0_30px_rgba(234,88,12,0.15)] transform hover:rotate-6 transition-transform">
            <Logo size={48} className="text-orange-500" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2 tracking-tight">SCOUT<span className="text-orange-500 underline decoration-2 underline-offset-4">STOCK</span></h1>
          <p className="text-slate-400 mb-8 text-sm">Gérez le matériel avec une interface immersive.</p>
          
          <form onSubmit={handleEmailAuth} className="space-y-4 mb-6 text-left">
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-2">Adresse E-mail</label>
              <input 
                required
                type="email" 
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setAuthError(null);
                }}
                className="immersive-input w-full"
                placeholder="scout@local.fr"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-2">Mot de passe</label>
              <input 
                required
                type="password" 
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setAuthError(null);
                }}
                className="immersive-input w-full"
                placeholder="••••••••"
              />
            </div>
            
            {authError && (
              <p className="text-xs font-bold text-red-400 text-center bg-red-950/20 border border-red-900/20 p-2 rounded-lg">{authError}</p>
            )}

            <button
               type="submit"
               disabled={authLoading}
               className="immersive-button-primary w-full shadow-orange-900/40 flex items-center justify-center gap-2"
             >
               {authLoading ? (
                 <>
                   <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                   Patience...
                 </>
               ) : (
                 isSignUp ? "Créer un compte" : "Se connecter"
               )}
             </button>
           </form>

           <div className="flex items-center gap-4 mb-6">
             <div className="flex-1 h-px bg-slate-800"></div>
             <span className="text-[10px] uppercase tracking-widest font-bold text-slate-600 whitespace-nowrap">Ou continuer avec</span>
             <div className="flex-1 h-px bg-slate-800"></div>
           </div>

           <button
             onClick={handleGoogleLogin}
             disabled={authLoading}
             className="w-full flex items-center justify-center gap-3 bg-white text-gray-900 py-3 px-4 rounded-xl font-bold hover:bg-gray-100 transition-all shadow-lg active:scale-[0.98] disabled:opacity-50"
           >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            Se connecter avec Google
          </button>

          <p className="mt-8 text-xs text-slate-500 font-medium">
            {isSignUp ? "Déjà un compte ?" : "Pas encore de compte ?"}
            <button 
              onClick={() => {
                setIsSignUp(!isSignUp);
                setAuthError(null);
              }}
              className="ml-2 text-orange-500 font-bold hover:underline"
            >
              {isSignUp ? "Se connecter" : "S'inscrire"}
            </button>
          </p>
        </motion.div>
      </div>
    );
  }

  if (!profile) {
    return (
      <OnboardingWizard 
        user={user}
        onCancel={() => signOut(auth)}
        onComplete={async (data, initialItems) => {
          if (!user) return;
          setSettingUp(true);
          try {
            let groupId = '';
            if (data.role === 'manager' && data.groupName) {
              // Creating a new group
              groupId = user.uid;
              const code = data.accessCode || (data.groupName.substring(0, 3).toUpperCase() + data.department.substring(0, 2)).replace(/[^A-Z0-9]/g, 'X');

              // 1. Create User Profile FIRST to satisfy security rules (isMemberOf, getRole())
              await setDoc(doc(db, 'userProfiles', user.uid), {
                id: user.uid,
                role: 'manager',
                displayName: data.name || user.displayName || '',
                email: user.email || '',
                groupId: groupId,
                groupName: data.groupName,
                updatedAt: serverTimestamp()
              });

              // 2. Create Group
              await setDoc(doc(db, 'groups', groupId), {
                name: data.groupName,
                accessCode: code,
                managerId: user.uid,
                department: data.department,
                memberCount: data.memberCount,
                territory: data.territory,
                address: data.address,
                units: [
                  { name: "Farfadets", color: "#84cc16" },
                  { name: "Louveteaux-Jeannettes", color: "#f97316" },
                  { name: "Scouts-Guides", color: "#3b82f6" },
                  { name: "Pionniers-Caravelles", color: "#ef4444" },
                  { name: "Compagnons", color: "#166534" }
                ],
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
              });

              // 3. Create default categories for stock (Safety check: only if group is brand new or has no cats)
              const existingCatsQuery = query(collection(db, 'categories'), where('groupId', '==', groupId));
              const existingCatsSnap = await getDocs(existingCatsQuery);
              if (existingCatsSnap.empty) {
                const initialCategories = ['Tentes', 'Malles', 'Cuisine', 'Exploration', 'Sécurité'];
                const categoryPromises = initialCategories.map(cat => 
                  addDoc(collection(db, 'categories'), {
                    name: cat,
                    groupId: groupId,
                    createdAt: serverTimestamp()
                  })
                );
                await Promise.all(categoryPromises);
              }

              // 4. Add initial items if provided
              if (initialItems && initialItems.length > 0) {
                const itemPromises = initialItems.map(item => 
                  addDoc(collection(db, 'items'), {
                    name: item.name,
                    category: item.category,
                    groupId: groupId,
                    status: 'available',
                    condition: 'good',
                    isBorrowable: true, // REQUIRED field in security rules
                    qrCode: `${item.name.substring(0,3).toUpperCase()}-${Math.floor(Math.random() * 1000)}`,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                  })
                );
                await Promise.all(itemPromises);
              }
            } else {
              // Chef setup OR Manager joining existing group
              const q = query(collection(db, 'groups'), where('accessCode', '==', data.accessCode));
              const querySnap = await getDocs(q);
              
              if (querySnap.empty) {
                throw new Error("Code d'accès invalide. Vérifiez auprès de votre responsable.");
              }

              const groupDoc = querySnap.docs[0];
              groupId = groupDoc.id;
              
              // Create User Profile
              await setDoc(doc(db, 'userProfiles', user.uid), {
                id: user.uid,
                role: data.role || 'chef',
                displayName: data.name || user.displayName || '',
                email: user.email || '',
                groupId: groupId,
                groupName: groupDoc.data().name,
                updatedAt: serverTimestamp()
              });
            }
            // Trigger tour after setup
            setTimeout(() => setRunTour(true), 1000);
          } catch (err: any) {
            console.error("Setup error:", err);
            alert(err.message || "Une erreur est survenue lors de la création du profil.");
            throw err; // Re-throw to inform OnboardingWizard to stop loading
          } finally {
            setSettingUp(false);
          }
        }}
      />
    );
  }

  const navItems = [
    { id: 'home', label: 'Accueil', icon: Home },
    { id: 'stock', label: 'Stock', icon: Box },
    { id: 'calendar', label: 'Calendrier', icon: Calendar },
    { id: 'maintenance', label: 'Maintenance', icon: Wrench, managerOnly: true },
    { id: 'scanner', label: 'Scanner', icon: QrCode },
  ].filter(item => !item.managerOnly || (profile && profile.role === 'manager'));

  return (
    <div className="min-h-screen bg-brand-bg flex selection:bg-orange-500/30">
      {/* Mobile Navbar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-brand-side border-b border-slate-800 flex items-center justify-between px-4 z-50">
        <div className="flex items-center gap-3">
          <Logo size={28} className="text-orange-500" />
          <span className="font-display font-black text-lg text-white tracking-tight uppercase">Scout<span className="text-orange-500">Stock</span></span>
        </div>
        <button 
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 text-slate-400 hover:bg-slate-800 rounded-lg transition-colors"
        >
          {isSidebarOpen ? <X /> : <Menu />}
        </button>
      </div>

      {/* Sidebar */}
      <aside className={`
        fixed inset-y-0 left-0 z-40 w-64 bg-brand-side border-r border-slate-800 transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="h-full flex flex-col">
          <div className="p-6">
            <div className="hidden lg:flex items-center gap-4 mb-12">
              <div className="w-12 h-12 bg-orange-600 rounded-2xl flex items-center justify-center text-white shadow-[0_0_20px_rgba(234,88,12,0.4)] transform -rotate-3">
                <Logo size={32} className="text-white" />
              </div>
              <div className="flex flex-col">
                <span className="font-display font-black text-xl text-white tracking-tighter leading-none">
                  SCOUT<span className="text-orange-500">STOCK</span>
                </span>
                <span className="text-[8px] font-black text-slate-500 uppercase tracking-[0.3em] mt-1">Management PRO</span>
              </div>
            </div>
            
            <nav className="space-y-1.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveView(item.id as ViewType);
                    setIsSidebarOpen(false);
                  }}
                  className={`
                    nav-${item.id} w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all group
                    ${activeView === item.id 
                      ? 'bg-slate-800/50 text-white border border-slate-700 shadow-lg shadow-black/20' 
                      : 'text-slate-400 hover:bg-slate-800/30 hover:text-slate-200'}
                  `}
                >
                  <item.icon className={`w-5 h-5 ${activeView === item.id ? 'text-orange-500' : 'group-hover:text-slate-300'}`} />
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="mt-auto p-6 space-y-6">
            <div className="p-4 bg-orange-950/10 border border-orange-900/20 rounded-2xl">
              <p className="text-[10px] uppercase tracking-wider text-orange-500 font-bold mb-2">Status Local</p>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_#22c55e]"></div>
                <p className="text-xs text-slate-400 font-medium whitespace-nowrap overflow-hidden text-ellipsis">Système Opérationnel</p>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-6">
              <div className="flex items-center justify-between mb-4 px-2">
                 <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-600">Mon Compte</p>
                 <NotificationBell 
                   userId={user.uid} 
                   className="notification-bell" 
                   onNavigate={(view) => setActiveView(view as any)}
                 />
              </div>
              <div 
                onClick={() => {
                  setActiveView('settings');
                  setIsSidebarOpen(false);
                }}
                className={`user-profile-trigger flex items-center gap-3 mb-4 p-2 rounded-xl transition-all cursor-pointer hover:bg-slate-800/50 group ${activeView === 'settings' ? 'bg-slate-800/80 border border-slate-700' : 'border border-transparent'}`}
              >
                <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center overflow-hidden border border-slate-700 shadow-inner group-hover:border-orange-500/30 transition-colors">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon className="w-5 h-5 text-slate-500 group-hover:text-orange-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate group-hover:text-orange-500 transition-colors">{user.displayName || 'Utilisateur'}</p>
                  <p className="text-[10px] text-slate-500 truncate font-medium uppercase tracking-tighter">{user.email}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-4 py-2 text-xs font-bold text-red-400 bg-red-950/20 hover:bg-red-950/40 border border-red-900/20 rounded-lg transition-all uppercase tracking-wider"
              >
                <LogOut className="w-3.5 h-3.5" />
                Déconnexion
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Backdrop */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-0 pt-16 lg:pt-0 overflow-y-auto h-screen relative">
        <div className="max-w-6xl mx-auto p-4 md:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2 }}
            >
              {activeView === 'home' && <HomeView setView={setActiveView} />}
              {activeView === 'stock' && <StockView />}
              {activeView === 'calendar' && <CalendarView />}
              {activeView === 'maintenance' && <MaintenanceView />}
              {activeView === 'settings' && <SettingsView />}
              {activeView === 'scanner' && <ScannerView onScan={(id) => {
                setActiveView('stock');
                // We'll need a way to trigger deep link to item details in stock view
                window.dispatchEvent(new CustomEvent('deepLinkItem', { detail: id }));
              }} />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Floating Help Button & Menu */}
        <div className="fixed bottom-8 right-8 z-[100] flex flex-col items-end gap-3">
          <AnimatePresence>
            {showHelpMenu && (
              <motion.div 
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.9 }}
                className="bg-brand-side border border-slate-800 rounded-3xl p-3 shadow-2xl flex flex-col gap-2 min-w-[200px]"
              >
                <button 
                  onClick={() => {
                    setRunTour(true);
                    setShowHelpMenu(false);
                  }}
                  className="w-full flex items-center gap-3 p-3 text-slate-400 hover:text-white hover:bg-slate-800 rounded-2xl transition-all font-black text-[10px] uppercase tracking-widest text-left"
                >
                  <MousePointer2 className="w-4 h-4 text-orange-500" />
                  Démarrer le tour
                </button>
                <button 
                  onClick={() => {
                    setIsHelpOpen(true);
                    setShowHelpMenu(false);
                  }}
                  className="w-full flex items-center gap-3 p-3 text-slate-400 hover:text-white hover:bg-slate-800 rounded-2xl transition-all font-black text-[10px] uppercase tracking-widest text-left"
                >
                  <Book className="w-4 h-4 text-orange-500" />
                  Guide complet
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          
          <button 
            onClick={() => setShowHelpMenu(!showHelpMenu)}
            className={`
              help-trigger w-16 h-16 rounded-[2rem] flex items-center justify-center shadow-2xl transition-all z-50 group border-4 border-slate-900
              ${showHelpMenu ? 'bg-orange-600 text-white rotate-90' : 'bg-slate-800 text-slate-400 hover:bg-orange-600 hover:text-white'}
            `}
            title="Besoin d'aide ?"
          >
            {showHelpMenu ? <X className="w-8 h-8" /> : <HelpCircle className="w-8 h-8" />}
          </button>
        </div>

        <HelpOverlay 
          isOpen={isHelpOpen} 
          onClose={() => setIsHelpOpen(false)} 
          activeView={activeView} 
        />

        {Joyride && (
          <Joyride
            steps={tourSteps}
            run={runTour}
            continuous
            showProgress
            showSkipButton
            styles={{
              options: {
                primaryColor: '#ea580c',
                textColor: '#f8fafc',
                backgroundColor: '#0f172a',
                arrowColor: '#0f172a',
              },
              tooltipContainer: {
                borderRadius: '24px',
                padding: '12px',
                border: '1px solid #1e293b'
              } as any,
              buttonNext: {
                borderRadius: '12px',
                fontFamily: 'inherit',
                fontWeight: '900',
                textTransform: 'uppercase',
                letterSpacing: '1px',
                fontSize: '10px'
              } as any,
              buttonBack: {
                fontFamily: 'inherit',
                fontWeight: '900',
                textTransform: 'uppercase',
                letterSpacing: '1px',
                fontSize: '10px',
                color: '#94a3b8'
              } as any
            } as any}
            callback={(data: any) => {
              const { status } = data;
              if (status === 'finished' || status === 'skipped') {
                setRunTour(false);
              }
            }}
          />
        )}
      </main>
    </div>
  );
}

const PublicItemSheet = ({ itemId, onBack }: { itemId: string, onBack: () => void }) => {
  const [item, setItem] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchItem = async () => {
      try {
        const itemSnap = await getDoc(doc(db, 'items', itemId));
        if (itemSnap.exists()) {
          setItem({ id: itemSnap.id, ...itemSnap.data() });
        } else {
          setError("Ce matériel n'existe pas ou a été supprimé.");
        }
      } catch (err) {
        setError("Impossible de charger les informations. Vérifiez votre connexion.");
      } finally {
        setLoading(false);
      }
    };
    fetchItem();
  }, [itemId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="min-h-screen bg-brand-bg p-8 flex flex-col items-center justify-center text-center">
        <Logo size={48} className="text-orange-500 mb-8 opacity-50" />
        <h2 className="text-2xl font-black text-white mb-4">Oups !</h2>
        <p className="text-slate-500 mb-10 max-w-xs">{error}</p>
        <button onClick={onBack} className="immersive-button-primary">Retour à l'accueil</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg p-4 md:p-8 flex items-center justify-center">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-brand-card border border-slate-800 rounded-[40px] p-8 md:p-12 max-w-2xl w-full shadow-2xl relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 w-full h-2 bg-orange-500"></div>
        <div className="absolute top-6 right-6">
           <button onClick={onBack} className="p-2 text-slate-500 hover:text-white"><XCircle className="w-8 h-8" /></button>
        </div>
        
        <div className="flex justify-between items-start mb-10">
          <div>
            <span className="text-[10px] font-black uppercase text-orange-500 tracking-[0.3em] font-display">{item.category}</span>
            <h1 className="text-4xl font-black text-white tracking-tight mt-1 truncate max-w-[300px] uppercase">{item.name}</h1>
          </div>
          <div className={`px-4 py-2 rounded-full border ${item.condition === 'good' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-red-500/10 border-red-500/30 text-red-500'} text-[10px] font-black uppercase tracking-widest`}>
            {item.condition === 'good' ? 'Opérationnel' : 'Défectueux'}
          </div>
        </div>

        <div className="space-y-10">
          <div className="grid grid-cols-2 gap-8">
             <div className="space-y-1">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Identifiant Unique</p>
                <p className="text-sm font-mono text-white tracking-wider font-bold">{item.id.toUpperCase()}</p>
             </div>
             <div className="space-y-1">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Dernière Mise à Jour</p>
                <p className="text-sm text-white font-bold uppercase tracking-tight">
                  {item.updatedAt ? format(item.updatedAt.toDate(), 'dd MMMM yyyy', { locale: fr }) : 'Non renseigné'}
                </p>
             </div>
          </div>

          <div className="bg-slate-900/50 p-6 rounded-3xl border border-slate-800">
             <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3 italic">Description Technique</p>
             <p className="text-slate-300 text-sm leading-relaxed">
               {item.description || "Aucune description supplémentaire fournie pour cet équipement."}
             </p>
          </div>

          {item.condition === 'defective' && (
            <div className="bg-red-500/10 p-6 rounded-3xl border border-red-500/20">
               <p className="text-[9px] font-black text-red-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                 <Wrench className="w-3 h-3" />
                 Diagnostic de panne
               </p>
               <p className="text-red-200/80 text-sm leading-relaxed font-medium italic">
                 "{item.defectDescription || 'Défaut signalé sans précision technique.'}"
               </p>
            </div>
          )}

          <div className="flex flex-col gap-4 pt-4">
            <button 
              onClick={() => window.location.href = window.location.origin} 
              className="immersive-button-primary w-full flex items-center justify-center gap-3"
            >
              <UserIcon className="w-4 h-4" />
              Accéder à l'application
            </button>
            <div className="flex items-center justify-center gap-2 py-4">
               <Logo size={16} className="text-slate-700" />
               <p className="text-[8px] text-center text-slate-700 font-black uppercase tracking-[0.4em]">
                  ScoutStock • Système de Traçabilité
               </p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
