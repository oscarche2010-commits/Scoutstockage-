import React, { useState } from 'react';
import { 
  X, 
  Book, 
  HelpCircle, 
  Lightbulb, 
  ShieldCheck, 
  Info,
  ChevronRight,
  MousePointer2,
  Bell,
  Box,
  Calendar,
  Wrench,
  QrCode,
  Settings,
  Home,
  Mail,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth } from '../../lib/firebase';

interface HelpOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  activeView: string;
}

export const HelpOverlay = ({ isOpen, onClose, activeView }: HelpOverlayProps) => {
  const getPageHelp = (view: string) => {
    switch (view) {
      case 'home':
        return {
          title: "Tableau de Bord",
          description: "La synthèse de votre activité scout.",
          sections: [
            {
              title: "Santé Stock",
              content: "Cet indicateur calcule le ratio entre le matériel en bon état et le matériel total. Un score élevé garantit des sorties sans mauvaises surprises."
            },
            {
              title: "Sorties Prochaines",
              content: "Affiche chronologiquement les événements à venir. Pratique pour anticiper la préparation des malles."
            },
            {
              title: "Activités Récentes",
              content: "Le fil d'actualité de votre matériel. Chaque ajout, signalement de défaut ou réparation est consigné ici."
            }
          ]
        };
      case 'stock':
        return {
          title: "Inventaire & Stock",
          description: "Le cœur de la gestion du matériel.",
          sections: [
            {
              title: "Ajouter du Matériel",
              content: "Utilisez le bouton '+' pour créer une fiche. Chaque objet possède un ID unique et peut être lié à une catégorie spécifique."
            },
            {
              title: "Étiquettes QR",
              content: "Chaque objet possède un code QR. Vous pouvez l'imprimer pour le coller sur le matériel et faciliter le scan."
            },
            {
              title: "Signalement de Défaut",
              content: "Un chef peut marquer un objet comme défectueux. Cela alerte immédiatement le responsable et désactive la réservation."
            },
            {
              title: "Gestion des Catégories",
              content: "Organisez votre matériel (Malles, Tentes, Cuisine) pour une recherche plus efficace."
            }
          ]
        };
      case 'calendar':
        return {
          title: "Calendrier des Sorties",
          description: "Planifiez et réservez en toute sérénité.",
          sections: [
            {
              title: "Créer un Événement",
              content: "Indiquez les dates, le type de sortie et l'unité concernée. L'événement apparaît alors sur le calendrier de tout le groupe."
            },
            {
              title: "Réservation de Matériel",
              content: "Lors de la création, sélectionnez les objets nécessaires. Ils seront marqués comme 'réservés' pour ces dates et ne pourront plus être choisis pour d'autres sorties simultanées."
            },
            {
              title: "États de Validation",
              content: "Une sortie peut être 'En attente' (soumise par un chef) ou 'Validée' (approuvée par le responsable matériel)."
            }
          ]
        };
      case 'maintenance':
        return {
          title: "Maintenance & Réparation",
          description: "Garantir la longévité de l'équipement.",
          sections: [
            {
              title: "Liste de Réparation",
              content: "Regroupe tout le matériel signalé défectueux. Seul le responsable matériel peut gérer cette vue."
            },
            {
              title: "Action de Réparation",
              content: "Une fois l'objet réparé, cliquez sur 'Réparé'. L'objet repasse en état 'Bon' et redevient disponible pour les réservations."
            },
            {
              title: "Historique",
              content: "Permet de suivre le nombre de fois qu'un objet a dû être réparé pour décider d'un éventuel remplacement."
            }
          ]
        };
      case 'scanner':
        return {
          title: "Scanner Optique",
          description: "Identification instantanée du matériel.",
          sections: [
            {
              title: "Scan Caméra",
              content: "Positionnez le QR code au centre du cadre HUD. La détection est automatique et instantanée dès que la mise au point est faite."
            },
            {
              title: "Saisie Manuelle",
              content: "En cas de code QR illisible (boue, déchirure), basculez sur le mode 'Manuel' pour taper l'identifiant alphanumeric de l'objet."
            },
            {
              title: "Flux de Session",
              content: "Toutes vos scans récents sont listés sur la droite pour une consultation rapide sans avoir à rescanner l'objet."
            }
          ]
        };
      case 'settings':
        return {
          title: "Paramètres & Sécurité",
          description: "Configurer votre espace de groupe.",
          sections: [
            {
              title: "Identité du Groupe",
              content: "Mettez à jour vos informations de territoire et département pour personnaliser l'interface."
            },
            {
               title: "Unités & Couleurs",
               content: "Définissez les branches de votre groupe (ex: Farfadets) et assignez-leur une couleur pour une reconnaissance visuelle instantanée."
            },
            {
              title: "Code d'Accès",
              content: "C'est la clé du coffre ! Transmettez ce code à vos chefs. En cas de départ d'un membre ou de compromission, utilisez le bouton de regénération pour changer le code immédiatement."
            }
          ]
        };
      default:
        return null;
    }
  };

  const [isContactOpen, setIsContactOpen] = React.useState(false);

  const navHelp = [
    { id: 'home', icon: Home, label: 'Accueil' },
    { id: 'stock', icon: Box, label: 'Stock' },
    { id: 'calendar', icon: Calendar, label: 'Sorties' },
    { id: 'maintenance', icon: Wrench, label: 'Entretien' },
    { id: 'scanner', icon: QrCode, label: 'Scan' },
    { id: 'settings', icon: Settings, label: 'Options' },
  ];

  const currentHelp = getPageHelp(activeView);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[60]"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-y-0 right-0 w-full max-w-xl bg-brand-side border-l border-slate-800 z-[70] shadow-2xl overflow-y-auto"
          >
            <div className="p-8">
              <div className="flex items-center justify-between mb-12">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-orange-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-orange-900/20">
                    <Book className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black text-white uppercase tracking-tight">Guide Scout</h2>
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-widest leading-none mt-1">Documentation Officielle</p>
                  </div>
                </div>
                <button 
                  onClick={onClose}
                  className="w-10 h-10 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-12">
                {/* Search / Breadcrumb */}
                <div className="flex items-center gap-3 p-4 bg-slate-900/50 rounded-2xl border border-slate-800">
                  <HelpCircle className="w-5 h-5 text-orange-500" />
                  <p className="text-sm font-bold text-slate-300">Aide contextuelle pour : <span className="text-white uppercase font-black ml-1">/{activeView}</span></p>
                </div>

                {/* Page Specific Guide */}
                {currentHelp && (
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-6"
                  >
                    <div className="relative pl-6 border-l-4 border-orange-500">
                      <h3 className="text-xl font-black text-white uppercase mb-2">{currentHelp.title}</h3>
                      <p className="text-slate-400 font-medium">{currentHelp.description}</p>
                    </div>

                    <div className="grid gap-4">
                      {currentHelp.sections.map((section, i) => (
                        <div key={i} className="p-6 bg-slate-900/30 rounded-3xl border border-slate-800/50 hover:border-slate-700 transition-all group">
                          <div className="flex items-start gap-4">
                            <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center text-orange-500 shrink-0 group-hover:scale-110 transition-transform">
                              <Lightbulb className="w-4 h-4" />
                            </div>
                            <div>
                              <h4 className="text-sm font-bold text-white mb-2 uppercase tracking-wide">{section.title}</h4>
                              <p className="text-xs text-slate-400 leading-relaxed font-medium">{section.content}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* General Topics */}
                <div className="space-y-6 pt-6 border-t border-slate-800">
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-4">Généralités de l'Application</h3>
                  
                  <div className="grid grid-cols-2 gap-3">
                    {navHelp.map((item) => (
                      <button 
                        key={item.id}
                        className={`p-4 rounded-2xl border flex flex-col items-center gap-3 transition-all ${activeView === item.id ? 'bg-orange-500/5 border-orange-500/30 text-white' : 'bg-slate-900/50 border-slate-800 text-slate-500 hover:text-slate-200 hover:border-slate-700'}`}
                      >
                        <item.icon className="w-5 h-5" />
                        <span className="text-[10px] font-black uppercase tracking-widest">{item.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="p-6 bg-emerald-500/5 rounded-3xl border border-emerald-500/20">
                    <div className="flex items-center gap-4 mb-3">
                      <ShieldCheck className="w-5 h-5 text-emerald-500" />
                      <h4 className="text-sm font-black text-white uppercase">Sécurité & Rôles</h4>
                    </div>
                    <p className="text-xs text-slate-400 font-medium leading-relaxed">
                      L'application distingue deux rôles : <strong>Responsable</strong> (gestion complète, maintenance, accès groupe) et <strong>Chef d'unité</strong> (consultation, signalement de défauts, réservations). Seul le Responsable peut approuver les nouvelles réservations.
                    </p>
                  </div>
                </div>

                <div className="p-8 text-center bg-slate-950/40 rounded-[2.5rem] border border-slate-800/50 relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:scale-125 transition-transform">
                    <Info className="w-24 h-24 text-white" />
                  </div>
                  <h4 className="text-white font-black uppercase tracking-tight mb-2">Un problème persistant ?</h4>
                  <p className="text-slate-500 text-xs font-medium mb-6">Contactez l'assistance technique pour toute question relative à votre base de données ou votre compte.</p>
                  <button 
                    onClick={() => setIsContactOpen(true)}
                    className="h-12 px-8 bg-white text-slate-950 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-orange-500 hover:text-white transition-all shadow-xl"
                  >
                    Contacter le support
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
          
          <ContactModal 
            isOpen={isContactOpen} 
            onClose={() => setIsContactOpen(false)} 
          />
        </>
      )}
    </AnimatePresence>
  );
};

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ContactModal = ({ isOpen, onClose }: ContactModalProps) => {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    setSending(true);
    
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subject: subject,
          message: message,
          from_name: auth.currentUser?.displayName || 'Utilisateur ScoutStock',
          user_email: auth.currentUser?.email || 'N/A'
        }),
      });

      if (response.ok) {
        alert("Message envoyé avec succès !");
        onClose();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || "Erreur lors de l'envoi");
      }
    } catch (error) {
      console.error("Failed to send email:", error);
      alert("Erreur lors de l'envoi du message. Veuillez réessayer plus tard.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            className="w-full max-w-lg bg-brand-side border border-slate-800 rounded-[3rem] p-10 shadow-2xl relative z-10 overflow-hidden"
          >
            <div className="absolute top-0 right-0 p-10 opacity-5 pointer-events-none">
               <Mail className="w-40 h-40 text-orange-500" />
            </div>

            <div className="flex items-center justify-between mb-8">
               <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-orange-500/10 rounded-2xl flex items-center justify-center text-orange-500 border border-orange-500/20">
                     <Mail className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black text-white tracking-tight uppercase">Support Technique</h2>
                    <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest leading-none mt-1">Nouveau Message</p>
                  </div>
               </div>
               <button 
                  onClick={onClose}
                  className="w-10 h-10 rounded-xl bg-slate-800/50 text-slate-500 hover:text-white flex items-center justify-center transition-colors"
               >
                  <X className="w-5 h-5" />
               </button>
            </div>

            <div className="space-y-6">
               <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Sujet du mail</label>
                  <input 
                    type="text"
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    placeholder="Ex: Problème de connexion, Bug d'affichage..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 transition-all outline-none"
                  />
               </div>

               <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Message</label>
                  <textarea 
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                    rows={6}
                    placeholder="Décrivez votre problème ou votre question ici..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-2xl px-6 py-4 text-white focus:border-orange-500 transition-all outline-none resize-none"
                  />
               </div>

               <button
                  onClick={handleSend}
                  disabled={!subject || !message || sending}
                  className="immersive-button-primary w-full h-14 disabled:opacity-50 disabled:grayscale"
               >
                  {sending ? (
                    <Loader2 className="w-6 h-6 animate-spin mx-auto" />
                  ) : (
                    "Envoyer le mail"
                  )}
               </button>

               <p className="text-[9px] text-center text-slate-500 font-medium tracking-wide">
                 Le message est envoyé directement depuis le site internet.
               </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
