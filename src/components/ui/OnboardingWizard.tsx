import React, { useState, useEffect, useRef } from 'react';
import { 
  User, 
  MapPin, 
  Users, 
  ArrowRight, 
  Check, 
  Info, 
  History, 
  Search,
  Box,
  Layout,
  Calendar
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Fix Leaflet marker icons which often don't load correctly in build environments
// @ts-ignore
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
// @ts-ignore
import markerIcon from 'leaflet/dist/images/marker-icon.png';
// @ts-ignore
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

const LocationMarker = ({ position, setPosition }: { position: { lat: number, lng: number }, setPosition: (p: { lat: number, lng: number }) => void }) => {
  const map = useMapEvents({
    click(e) {
      setPosition(e.latlng);
    },
  });

  useEffect(() => {
    map.flyTo(position, map.getZoom());
  }, [position, map]);

  return position ? <Marker position={position} /> : null;
};

interface OnboardingWizardProps {
  onComplete: (data: any, initialItems: any[]) => void;
  onCancel: () => void;
  user: any;
}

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

export const OnboardingWizard = ({ onComplete, onCancel, user }: OnboardingWizardProps) => {
  const [step, setStep] = useState(1);
  const [isCompleting, setIsCompleting] = useState(false);
  const [role, setRole] = useState<'manager' | 'chef'>('manager');
  const [managerMode, setManagerMode] = useState<'create' | 'join'>('create');
  const [groupName, setGroupName] = useState('');
  const [territory, setTerritory] = useState('');
  const [memberCount, setMemberCount] = useState<number>(0);
  const [address, setAddress] = useState('');
  const [coordinates, setCoordinates] = useState({ lat: 48.8566, lng: 2.3522 }); // Default to Paris
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Reverse geocoding when coordinates change via map click
  const performReverseGeocoding = async (lat: number, lng: number) => {
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
      const data = await response.json();
      if (data && data.display_name) {
        setAddress(data.display_name);
      }
    } catch (error) {
      console.error("Reverse geocoding error:", error);
    }
  };

  const handleMapMove = (newCoords: { lat: number, lng: number }) => {
    setCoordinates(newCoords);
    performReverseGeocoding(newCoords.lat, newCoords.lng);
  };

  // Address search with debounce
  useEffect(() => {
    if (address.length < 3 || isSearching) return;

    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=5&countrycodes=fr`);
        const data = await response.json();
        setSuggestions(data);
        setShowSuggestions(data.length > 0);
      } catch (error) {
        console.error("Geocoding error:", error);
      }
    }, 500);

    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [address]);

  const selectSuggestion = (suggestion: any) => {
    setIsSearching(true);
    setAddress(suggestion.display_name);
    setCoordinates({ lat: parseFloat(suggestion.lat), lng: parseFloat(suggestion.lon) });
    setSuggestions([]);
    setShowSuggestions(false);
    // Use a timeout to re-enable searching after the state updates
    setTimeout(() => setIsSearching(false), 800);
  };
  const [accessCode, setAccessCode] = useState('');
  const [department, setDepartment] = useState('');

  // Initial items storage
  const [initialItems, setInitialItems] = useState<any[]>([]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Tentes');

  const nextStep = () => setStep(s => s + 1);
  const prevStep = () => setStep(s => s - 1);

  const steps = [
    { id: 1, title: 'Rôle', icon: User },
    { id: 2, title: 'Groupe', icon: Users },
    ...((role === 'manager' && managerMode === 'create') ? [
      { id: 3, title: 'Local', icon: MapPin },
      { id: 4, title: 'Stock', icon: Box },
    ] : [])
  ];

  const handleFinish = async () => {
    setIsCompleting(true);
    try {
      await onComplete({
        role,
        groupName,
        territory,
        memberCount,
        address,
        coordinates,
        accessCode,
        department
      }, initialItems);
    } catch (error) {
      console.error("Onboarding failed", error);
      setIsCompleting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-brand-bg p-4 selection:bg-orange-500/30">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-brand-card border border-slate-800 p-8 rounded-[40px] shadow-2xl max-w-2xl w-full relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-orange-600 via-orange-400 to-orange-600"></div>
        
        {/* Progress Bar */}
        <div className="flex items-center justify-between mb-8 px-4">
          {steps.map((s, i) => (
            <React.Fragment key={s.id}>
              <div className="flex flex-col items-center gap-2">
                <div className={`
                  w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all
                  ${step >= s.id ? 'bg-orange-600 border-orange-600 text-white' : 'border-slate-800 text-slate-600'}
                `}>
                  {step > s.id ? <Check className="w-4 h-4" /> : <s.icon className="w-4 h-4" />}
                </div>
                <span className={`text-[8px] font-black uppercase tracking-widest ${step >= s.id ? 'text-white' : 'text-slate-600'}`}>
                  {s.title}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div className={`flex-1 h-px mx-2 ${step > s.id ? 'bg-orange-600' : 'bg-slate-800'}`} />
              )}
            </React.Fragment>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div 
              key="step1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="text-center mb-8">
                <h2 className="text-2xl font-black text-white uppercase tracking-tight mb-2">Bienvenue sur <span className="text-orange-500">ScoutStock</span></h2>
                <p className="text-slate-500 text-sm font-medium">Quel est votre rôle dans le groupe ?</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  onClick={() => setRole('manager')}
                  className={`
                    p-6 rounded-3xl border-2 transition-all text-left flex flex-col gap-4 group
                    ${role === 'manager' ? 'bg-orange-600/10 border-orange-600' : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'}
                  `}
                >
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${role === 'manager' ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-500'}`}>
                    <User className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-black uppercase tracking-widest ${role === 'manager' ? 'text-white' : 'text-slate-400'}`}>Responsable Matériel</h3>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed mt-1">Créez le groupe, gérez l'inventaire complet et suivez les prêts.</p>
                  </div>
                </button>

                <button
                  onClick={() => setRole('chef')}
                  className={`
                    p-6 rounded-3xl border-2 transition-all text-left flex flex-col gap-4 group
                    ${role === 'chef' ? 'bg-orange-600/10 border-orange-600' : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'}
                  `}
                >
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${role === 'chef' ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-500'}`}>
                    <Users className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-black uppercase tracking-widest ${role === 'chef' ? 'text-white' : 'text-slate-400'}`}>Chef d'unité</h3>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed mt-1">Rejoignez un groupe existant via un code pour reserver du matériel.</p>
                  </div>
                </button>
              </div>

              <button 
                onClick={nextStep}
                className="immersive-button-primary w-full flex items-center justify-center gap-2"
              >
                Continuer <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}

          {step === 2 && role === 'manager' && (
            <motion.div 
              key="step2-manager"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="text-center mb-6">
                <h2 className="text-2xl font-black text-white uppercase tracking-tight mb-2">Configuration Groupe</h2>
                <p className="text-slate-500 text-sm font-medium">Rejoignez un groupe existant ou créez-en un nouveau.</p>
              </div>

              <div className="flex gap-4 p-1 bg-slate-950 rounded-2xl border border-slate-800">
                <button 
                  onClick={() => setManagerMode('create')}
                  className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${managerMode === 'create' ? 'bg-orange-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                >
                  Créer
                </button>
                <button 
                  onClick={() => setManagerMode('join')}
                  className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${managerMode === 'join' ? 'bg-orange-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                >
                  Rejoindre
                </button>
              </div>

              {managerMode === 'join' ? (
                <div className="py-8">
                  <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-4 text-center">Code d'accès Responsable</label>
                  <input 
                    required
                    type="text" 
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                    className="immersive-input w-full text-center text-4xl font-black tracking-[0.5em] h-24"
                    placeholder="CODE"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="md:col-span-2">
                    <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-2">Nom du Groupe</label>
                    <input 
                      required
                      type="text" 
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      className="immersive-input w-full"
                      placeholder="Ex: Scouts de l'Escaut - Valenciennes"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-2">Nom du Territoire</label>
                    <select 
                      required
                      value={territory}
                      onChange={(e) => setTerritory(e.target.value)}
                      className="immersive-input w-full appearance-none cursor-pointer"
                    >
                      <option value="" className="bg-brand-card">Sélectionner un territoire...</option>
                      {TERRITORIES.map(t => (
                        <option key={t} value={t} className="bg-brand-card">{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-2">Nombre d'adhérents (est.)</label>
                    <input 
                      required
                      type="number" 
                      value={memberCount}
                      onChange={(e) => setMemberCount(parseInt(e.target.value))}
                      className="immersive-input w-full"
                      placeholder="Ex: 120"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-2">Département</label>
                    <input 
                      required
                      type="text" 
                      maxLength={2}
                      value={department}
                      onChange={(e) => setDepartment(e.target.value.replace(/\D/g, ''))}
                      className="immersive-input w-full"
                      placeholder="Ex: 59"
                    />
                  </div>
                </div>
              )}

              <div className="flex gap-4">
                <button onClick={prevStep} className="flex-1 py-4 text-[10px] font-black uppercase text-slate-500 hover:text-white transition-all">Précédent</button>
                <button 
                  disabled={managerMode === 'create' ? (!groupName || !territory) : !accessCode} 
                  onClick={managerMode === 'join' ? handleFinish : nextStep} 
                  className="flex-[2] immersive-button-primary flex items-center justify-center gap-2"
                >
                  {managerMode === 'join' ? (
                    <>Finaliser <Check className="w-4 h-4" /></>
                  ) : (
                    <>Continuer <ArrowRight className="w-4 h-4" /></>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && role === 'chef' && (
            <motion.div 
              key="step2-chef"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="text-center mb-6">
                <h2 className="text-2xl font-black text-white uppercase tracking-tight mb-2">Rejoindre un Groupe</h2>
                <p className="text-slate-500 text-sm font-medium">Entrez le code d'accès fourni par votre responsable.</p>
              </div>

              <div className="py-8">
                <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-4 text-center">Code d'accès</label>
                <input 
                  required
                  type="text" 
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                  className="immersive-input w-full text-center text-4xl font-black tracking-[0.5em] h-24"
                  placeholder="Ex: SM59"
                />
              </div>

              <div className="flex gap-4">
                <button onClick={prevStep} className="flex-1 py-4 text-[10px] font-black uppercase text-slate-500 hover:text-white transition-all">Précédent</button>
                <button disabled={!accessCode} onClick={handleFinish} className="flex-[2] immersive-button-primary flex items-center justify-center gap-2">Rejoindre le Groupe <ArrowRight className="w-4 h-4" /></button>
              </div>
            </motion.div>
          )}

          {step === 100 /* Placeholder logic */ && null}

          {/* Actual Step 3 for Managers: Location Mapping */}
          {step === 3 && role === 'manager' && (
             <motion.div 
               key="step3-map"
               initial={{ opacity: 0, x: 20 }}
               animate={{ opacity: 1, x: 0 }}
               exit={{ opacity: 0, x: -20 }}
               className="space-y-6"
             >
               <div className="text-center mb-6">
                 <h2 className="text-2xl font-black text-white uppercase tracking-tight mb-2">Adresse du Local</h2>
                 <p className="text-slate-500 text-sm font-medium">Où se trouve votre base de scoutisme ?</p>
               </div>

               <div className="space-y-4">
                 <div className="relative z-[1000]">
                  <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3 shadow-2xl">
                    <Search className="w-5 h-5 text-slate-400" />
                    <input 
                      type="text"
                      value={address}
                      onChange={(e) => {
                        setAddress(e.target.value);
                        if (e.target.value.length < 3) setShowSuggestions(false);
                      }}
                      placeholder="Ex: 12 rue de la Paix, Paris"
                      className="bg-transparent border-0 text-sm text-white focus:ring-0 w-full placeholder-example"
                    />
                  </div>
                  
                  <AnimatePresence>
                    {showSuggestions && (
                      <motion.div 
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute left-0 right-0 mt-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl max-h-60 overflow-y-auto"
                      >
                        {suggestions.map((suggestion, idx) => (
                          <button
                            key={idx}
                            onClick={() => selectSuggestion(suggestion)}
                            className="w-full text-left p-4 hover:bg-slate-800 transition-colors border-b border-slate-800 last:border-0"
                          >
                            <div className="flex items-start gap-3">
                              <MapPin className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                              <span className="text-[10px] sm:text-xs font-medium text-slate-300 leading-normal">
                                {suggestion.display_name}
                              </span>
                            </div>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                 </div>

                 <div className="w-full h-64 rounded-[32px] border border-slate-800 overflow-hidden relative group">
                   <MapContainer 
                     center={coordinates} 
                     zoom={13} 
                     style={{ height: '100%', width: '100%' }}
                     scrollWheelZoom={false}
                   >
                     <TileLayer
                       attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                       url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                     />
                     <LocationMarker position={coordinates} setPosition={handleMapMove} />
                   </MapContainer>
                 </div>
               </div>

               <div className="flex gap-4">
                <button onClick={prevStep} className="flex-1 py-4 text-[10px] font-black uppercase text-slate-500 hover:text-white transition-all">Précédent</button>
                <button disabled={!address} onClick={nextStep} className="flex-[2] immersive-button-primary flex items-center justify-center gap-2">Confirmer le Local <ArrowRight className="w-4 h-4" /></button>
              </div>
             </motion.div>
          )}

          {/* Step 4: Initial Inventory - Real Data Entry */}
          {step === 4 && (
            <motion.div 
               key="step4-inventory"
               initial={{ opacity: 0, x: 20 }}
               animate={{ opacity: 1, x: 0 }}
               exit={{ opacity: 0, x: -20 }}
               className="space-y-6"
             >
               <div className="text-center mb-6">
                 <h2 className="text-2xl font-black text-white uppercase tracking-tight mb-2">Premier Inventaire</h2>
                 <p className="text-slate-500 text-sm font-medium">Ajoutez quelques objets pour commencer tout de suite.</p>
               </div>

               <div className="space-y-4">
                 <div className="flex gap-2">
                   <div className="flex-1 space-y-1">
                     <input 
                       type="text"
                       value={newItemName}
                       onChange={(e) => setNewItemName(e.target.value)}
                       className="immersive-input w-full"
                       placeholder="Ex: Tente 4 Places, Scie..."
                     />
                   </div>
                   <div className="w-32 space-y-1">
                     <select 
                       value={newItemCategory}
                       onChange={(e) => setNewItemCategory(e.target.value)}
                       className="immersive-input w-full appearance-none h-[42px]"
                     >
                       {['Tentes', 'Malles', 'Cuisine', 'Exploration', 'Sécurité'].map(cat => (
                         <option key={cat} value={cat} className="bg-brand-card">{cat}</option>
                       ))}
                     </select>
                   </div>
                   <button 
                    onClick={() => {
                      if (newItemName) {
                        setInitialItems([...initialItems, { name: newItemName, category: newItemCategory }]);
                        setNewItemName('');
                      }
                    }}
                    className="w-10 h-[42px] bg-orange-600 rounded-xl flex items-center justify-center text-white"
                   >
                     <ArrowRight className="w-4 h-4" />
                   </button>
                 </div>

                 <div className="max-h-48 overflow-y-auto space-y-2 pr-2">
                   {initialItems.length === 0 ? (
                     <div className="p-8 border-2 border-dashed border-slate-800 rounded-[32px] text-center">
                       <p className="text-[10px] uppercase font-black text-slate-600 tracking-widest">Liste vide</p>
                     </div>
                   ) : (
                     initialItems.map((item, idx) => (
                       <div key={idx} className="flex items-center justify-between p-3 bg-slate-900/50 border border-slate-800 rounded-2xl group">
                         <div className="flex flex-col">
                           <span className="text-xs font-bold text-white uppercase tracking-wider">{item.name}</span>
                           <span className="text-[8px] font-black text-orange-500 uppercase tracking-widest">{item.category}</span>
                         </div>
                         <button 
                          onClick={() => setInitialItems(initialItems.filter((_, i) => i !== idx))}
                          className="p-2 text-slate-600 hover:text-red-400"
                         >
                           <History className="w-3.5 h-3.5" />
                         </button>
                       </div>
                     ))
                   )}
                 </div>
               </div>

               <div className="flex gap-4">
                <button onClick={prevStep} disabled={isCompleting} className="flex-1 py-4 text-[10px] font-black uppercase text-slate-500 hover:text-white transition-all disabled:opacity-30">Précédent</button>
                <button 
                  disabled={isCompleting}
                  onClick={handleFinish} 
                  className="flex-[2] bg-emerald-600 text-white py-4 rounded-2xl font-black text-[12px] uppercase tracking-[0.2em] shadow-lg shadow-emerald-950/40 hover:bg-emerald-500 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isCompleting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Finalisation...
                    </>
                  ) : (
                    <>Finaliser l'inscription <Check className="w-5 h-5" /></>
                  )}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
