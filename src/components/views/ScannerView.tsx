import React, { useState, useEffect, useRef } from 'react';
import QrScanner from 'react-qr-scanner';
import { 
  QrCode, 
  Camera, 
  CameraOff, 
  RefreshCw,
  Search,
  Keyboard,
  ArrowRight,
  History,
  Info,
  Maximize,
  FlipHorizontal,
  Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ScannerViewProps {
  onScan: (itemId: string) => void;
}

interface ScanHistory {
  id: string;
  timestamp: number;
}

export const ScannerView: React.FC<ScannerViewProps> = ({ onScan }) => {
  const [error, setError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(true);
  const [manualId, setManualId] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [scanHistory, setScanHistory] = useState<ScanHistory[]>([]);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [scannedFeedback, setScannedFeedback] = useState(false);
  
  const lastScanRef = useRef<{ id: string, time: number }>({ id: '', time: 0 });

  useEffect(() => {
    // Auto-detect device type
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    setShowManual(!isMobile);

    // Load local history for the session
    try {
      const saved = sessionStorage.getItem('scout_scan_history');
      if (saved && saved !== 'undefined' && saved !== 'null') {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setScanHistory(parsed);
        }
      }
    } catch (e) {
      console.error("Failed to parse scan history", e);
    }
  }, []);

  const addToHistory = (id: string) => {
    const newHistory = [{ id, timestamp: Date.now() }, ...scanHistory.filter(s => s.id !== id).slice(0, 4)];
    setScanHistory(newHistory);
    sessionStorage.setItem('scout_scan_history', JSON.stringify(newHistory));
  };

  const handleScan = (data: any) => {
    if (data && data.text) {
      // Debounce logic: prevent multiple scans of the same item within 2 seconds
      const now = Date.now();
      if (data.text === lastScanRef.current.id && now - lastScanRef.current.time < 2000) {
        return;
      }

      lastScanRef.current = { id: data.text, time: now };
      
      setScannedFeedback(true);
      setTimeout(() => setScannedFeedback(false), 800);

      try {
        const url = new URL(data.text);
        const itemId = url.searchParams.get('item');
        const finalId = itemId || data.text;
        
        addToHistory(finalId);
        onScan(finalId);
      } catch (e) {
        addToHistory(data.text);
        onScan(data.text);
      }
    }
  };

  const handleError = (err: any) => {
    console.error(err);
    setError("Le système n'a pas pu accéder à votre caméra. Vérifiez les autorisations de votre navigateur.");
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualId.trim()) {
      setScannedFeedback(true);
      setTimeout(() => setScannedFeedback(false), 800);
      addToHistory(manualId.trim());
      onScan(manualId.trim());
      setManualId('');
    }
  };

  const toggleCamera = () => {
    setFacingMode(prev => prev === 'environment' ? 'user' : 'environment');
    setError(null);
  };

  const previewStyle = {
    height: '100%',
    width: '100%',
    objectFit: 'cover' as 'cover',
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <header className="space-y-1">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-orange-500">Flux Optique Direct</p>
          <h1 className="text-4xl md:text-5xl font-black text-white tracking-tight uppercase">
            Scanner<span className="text-orange-500">.</span>
          </h1>
        </header>

        <div className="scanner-mode-toggle flex bg-slate-900/50 p-1 rounded-2xl border border-slate-800">
           <button 
             onClick={() => setShowManual(false)}
             className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${!showManual ? 'bg-orange-500 text-white shadow-lg shadow-orange-950/20' : 'text-slate-500 hover:text-slate-300'}`}
           >
             Caméra
           </button>
           <button 
             onClick={() => setShowManual(true)}
             className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${showManual ? 'bg-orange-500 text-white shadow-lg shadow-orange-950/20' : 'text-slate-500 hover:text-slate-300'}`}
           >
             Manuel
           </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Scanner Main Area */}
        <div className="lg:col-span-7 space-y-6">
          <div className="relative aspect-square md:aspect-[4/3] bg-slate-950 rounded-[40px] overflow-hidden border-8 border-slate-900 shadow-2xl ring-1 ring-slate-800 group">
            <AnimatePresence mode="wait">
              {!showManual ? (
                <motion.div 
                  key="camera"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-full h-full"
                >
                  {isScanning && !error ? (
                    <>
                      <QrScanner
                        delay={100}
                        style={previewStyle}
                        onError={handleError}
                        onScan={handleScan}
                        constraints={{
                          video: { facingMode: facingMode }
                        }}
                      />
                      
                      {/* HUD Overlay - Enhanced for better alignment */}
                      <div className="scanner-hud absolute inset-0 pointer-events-none p-6 md:p-10 flex flex-col justify-between z-10">
                        <div className="flex justify-between items-start">
                          <div className="w-20 h-20 border-l-4 border-t-4 border-orange-500 rounded-tl-3xl shadow-[0_0_15px_rgba(234,88,12,0.4)]" />
                          <div className="w-20 h-20 border-r-4 border-t-4 border-orange-500 rounded-tr-3xl shadow-[0_0_15px_rgba(234,88,12,0.4)]" />
                        </div>
                        
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 border-2 border-white/10 rounded-[2rem] flex items-center justify-center">
                           <div className="w-48 h-48 border border-orange-500/30 rounded-[1.5rem] animate-pulse" />
                           <div className="absolute w-2 h-2 bg-orange-500 rounded-full shadow-[0_0_10px_#ea580c]" />
                        </div>

                        <div className="flex justify-between items-end">
                          <div className="w-20 h-20 border-l-4 border-b-4 border-orange-500 rounded-bl-3xl shadow-[0_0_15px_rgba(234,88,12,0.4)]" />
                          <div className="w-20 h-20 border-r-4 border-b-4 border-orange-500 rounded-br-3xl shadow-[0_0_15px_rgba(234,88,12,0.4)]" />
                        </div>
                        
                        <motion.div 
                          animate={{ top: ['20%', '80%', '20%'] }}
                          transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
                          className="absolute left-[10%] right-[10%] h-px bg-gradient-to-r from-transparent via-orange-500 to-transparent shadow-[0_0_15px_#ea580c]"
                        />
                      </div>

                      {/* Camera Controls */}
                      <div className="absolute top-6 right-6 flex flex-col gap-3 z-30">
                        <button 
                          onClick={toggleCamera}
                          className="w-12 h-12 bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl flex items-center justify-center text-white hover:bg-black/60 transition-colors"
                          title="Changer de caméra"
                        >
                          <FlipHorizontal className="w-5 h-5" />
                        </button>
                        <button 
                          onClick={() => { setError(null); setIsScanning(true); }}
                          className="w-12 h-12 bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl flex items-center justify-center text-white hover:bg-black/60 transition-colors"
                          title="Rafraîchir"
                        >
                          <RefreshCw className="w-5 h-5" />
                        </button>
                      </div>

                      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-black/60 backdrop-blur-xl px-6 py-3 rounded-full border border-white/10 z-30">
                        <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_#ef4444]"></div>
                        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white">Capture Active</span>
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-12 text-center">
                      <div className="w-24 h-24 bg-red-950/20 border border-red-500/20 rounded-[32px] flex items-center justify-center mb-8 shadow-2xl">
                        <CameraOff className="w-10 h-10 text-red-500" />
                      </div>
                      <h3 className="text-2xl font-black text-white tracking-tight mb-3">Erreur de Flux</h3>
                      <p className="text-slate-500 text-sm mb-10 leading-relaxed max-w-xs">{error || "Initialisation de la caméra..."}</p>
                      <button 
                        onClick={() => { setError(null); setIsScanning(true); }}
                        className="px-10 py-4 bg-slate-100 text-slate-900 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-white transition-all shadow-xl active:scale-95 flex items-center gap-3"
                      >
                        <RefreshCw className="w-4 h-4" /> Réessayer
                      </button>
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div 
                  key="manual"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.05 }}
                  className="w-full h-full flex flex-col items-center justify-center p-12 bg-slate-900/40"
                >
                  <div className="w-20 h-20 bg-orange-500/10 border border-orange-500/20 rounded-[32px] flex items-center justify-center mb-8">
                     <Keyboard className="w-10 h-10 text-orange-500" />
                  </div>
                  <h3 className="text-2xl font-black text-white tracking-tight mb-2">Saisie Manuelle</h3>
                  <p className="text-slate-500 text-sm mb-10 text-center max-w-xs">Entrez directement l'identifiant matériel imprimé sur l'étiquette QR.</p>
                  
                  <form onSubmit={handleManualSubmit} className="w-full max-w-sm space-y-4">
                     <div className="relative">
                        <input 
                          autoFocus
                          type="text"
                          value={manualId}
                          onChange={e => setManualId(e.target.value)}
                          placeholder="Ex: Tente-01-RA"
                          className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl px-6 py-5 text-white font-black tracking-widest focus:border-orange-500 outline-none transition-all pr-16"
                        />
                        <button 
                          type="submit"
                          className="absolute right-3 top-3 bottom-3 w-12 bg-orange-500 hover:bg-orange-400 text-white rounded-xl flex items-center justify-center shadow-lg shadow-orange-950/40 transition-all"
                        >
                           <ArrowRight className="w-6 h-6" />
                        </button>
                     </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Success Feedback Animation (Shared) */}
            <AnimatePresence>
              {scannedFeedback && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-50 pointer-events-none flex items-center justify-center"
                >
                   <motion.div 
                     initial={{ opacity: 0 }}
                     animate={{ opacity: 1 }}
                     className="bg-emerald-500/20 inset-0 absolute backdrop-blur-[2px]"
                   />
                   <motion.div 
                     initial={{ scale: 0.5, opacity: 0 }}
                     animate={{ scale: 1.2, opacity: 1 }}
                     className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center shadow-[0_0_50px_rgba(16,185,129,0.5)] z-50"
                   >
                      <Check className="w-12 h-12 text-white" />
                   </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="bg-slate-900/40 border border-slate-800 rounded-[32px] p-8 flex items-start gap-5">
            <div className="w-12 h-12 bg-blue-500/10 rounded-2xl flex items-center justify-center flex-shrink-0">
               <Info className="w-6 h-6 text-blue-500" />
            </div>
            <div>
               <h4 className="text-white font-bold mb-1 tracking-tight" id="scanner-help-title">Besoin d'aide ?</h4>
               <p className="text-slate-500 text-xs leading-relaxed" id="scanner-help-text">
                  Placez le QR code au centre du cadre. Dans des conditions de faible luminosité, assurez-vous que l'écran est à son maximum. Vous pouvez imprimer vos étiquettes depuis l'onglet Stock.
               </p>
            </div>
          </div>
        </div>

        {/* Sidebar / Stats */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-slate-900/60 border border-slate-800/50 rounded-[40px] p-8 space-y-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <History className="w-5 h-5 text-orange-500" />
                <h3 className="font-black text-white text-[10px] uppercase tracking-[0.2em]">Flux de Session</h3>
              </div>
              <button 
                onClick={() => { setScanHistory([]); sessionStorage.removeItem('scout_scan_history'); }}
                className="text-[10px] font-bold text-slate-600 hover:text-red-500 transition-colors uppercase tracking-widest"
              >
                Vider
              </button>
            </div>

            <div className="space-y-3">
               {scanHistory.map((scan, i) => (
                  <motion.div 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.1 }}
                    key={`${scan.id}-${scan.timestamp}`}
                    className="flex items-center justify-between p-4 bg-slate-950/50 rounded-2xl border border-slate-800/50 hover:border-orange-500/30 group transition-all cursor-pointer"
                    onClick={() => onScan(scan.id)}
                  >
                    <div className="flex items-center gap-4">
                       <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center">
                          <QrCode className="w-5 h-5 text-slate-500 group-hover:text-orange-500 transition-colors" />
                       </div>
                       <div>
                          <p className="text-sm font-black text-white tracking-widest">{scan.id}</p>
                          <p className="text-[10px] text-slate-600 font-bold uppercase tracking-tighter">Capture {new Date(scan.timestamp).toLocaleTimeString()}</p>
                       </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-800 group-hover:text-orange-500 transition-colors" />
                  </motion.div>
               ))}
               {scanHistory.length === 0 && (
                  <div className="py-12 flex flex-col items-center justify-center text-center opacity-30">
                     <Search className="w-10 h-10 mb-4" />
                     <p className="text-xs font-bold uppercase tracking-widest">Aucune donnée capturée</p>
                  </div>
               )}
            </div>

            <div className="pt-6 border-t border-slate-800/50">
               <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-6 flex items-center gap-6">
                  <div className="relative">
                    <Maximize className="w-8 h-8 text-emerald-500" />
                    <div className="absolute inset-0 bg-emerald-500/20 blur-xl"></div>
                  </div>
                  <div>
                    <h5 className="text-emerald-500 font-black text-[10px] uppercase tracking-widest mb-1">Algorithme V.2</h5>
                    <p className="text-white text-sm font-bold tracking-tight italic">Optimisé pour les étiquettes abîmées & milieux sombres.</p>
                  </div>
               </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-[40px] p-8 text-white relative overflow-hidden group shadow-2xl shadow-orange-950/40">
             <div className="absolute -right-4 -bottom-4 w-32 h-32 text-white/10 group-hover:scale-110 transition-transform duration-700">
                <QrCode className="w-full h-full rotate-12" />
             </div>
             <h3 className="text-xl font-bold tracking-tight mb-2">Mode Mobile</h3>
             <p className="text-orange-100 text-xs font-medium leading-relaxed mb-6">
                Utilisez votre smartphone sur le terrain pour une réactivité maximale lors des sorties scouts.
             </p>
             <div className="flex gap-2">
                <div className="px-3 py-1.5 bg-white/20 backdrop-blur-md rounded-lg text-[10px] font-bold uppercase tracking-widest">PWA Ready</div>
                <div className="px-3 py-1.5 bg-white/20 backdrop-blur-md rounded-lg text-[10px] font-bold uppercase tracking-widest">Sync Firebase</div>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
};
