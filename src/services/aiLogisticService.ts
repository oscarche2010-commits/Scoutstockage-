import { GoogleGenAI, Type } from "@google/genai";
import { Item } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export interface AILogisticParams {
  weather: string;
  numYouthGirls: number;
  numYouthBoys: number;
  numLeaders: number;
  startDate: Date;
  endDate: Date;
  location: string;
}

export interface AIRecommendation {
  itemId: string;
  reason: string;
  quantity: number;
}

export interface AIRestockSuggestion {
  category: string;
  missingQuantity: number;
  reason: string;
}

export interface AIResult {
  recommendations: AIRecommendation[];
  summary: string;
  shortages: AIRestockSuggestion[];
}

export const aiLogisticService = {
  async generateMaterialList(params: AILogisticParams, availableItems: Item[]): Promise<AIResult> {
    const numDays = Math.ceil((params.endDate.getTime() - params.startDate.getTime()) / (1000 * 60 * 60 * 24)) || 1;

    // Standardize items for the prompt
    const itemsData = availableItems
      .filter(i => i.condition === 'good')
      .map(i => ({
        id: i.id,
        name: i.name,
        category: i.category,
        description: i.description || ''
      }));

    const systemInstruction = `
      Tu es un expert en logistique scoute.
      Ta mission est de recommander une liste précise de matériel à partir d'un inventaire donné.
      
      NOUVELLES RÈGLES LOGISTIQUES :
      1. HÉBERGEMENT (TENTES) :
         - Détecte si c'est un camp/camping via le lieu (ex: "Camping", "Terrain"). Si c'est en "Dur" ou "Local", pas de tentes.
         - CAPACITÉ : Par défaut, 6 personnes par tente.
         - INTELLIGENCE NOM : Si le nom de l'objet contient un chiffre suivi de "places" (ex: "Tente 8 places"), utilise ce chiffre comme capacité réelle.
         - MIXITÉ : Séparation STRICTE filles et garçons.
         - SÉPARATION ÂGES : Les chefs ne dorment pas avec les jeunes.
         - TENTE MAÎTRISE : 1 tente spécifique pour les chefs.
         - TENTE INFIRMERIE : Toujours 1 petite tente supplémentaire.
      2. KITS ET MALLES :
         - MAXIMUM UNE (1) MALLE par fonction pour TOUT l'événement :
           * 1 Malle Cuisine max.
           * 1 Malle Infirmerie/Secours max.
           * 1 Malle Outils max.
      3. INDISPENSABLES :
         - EAU : 1 bidon de 20L pour 10 personnes.
         - HYGIÈNE : 1 pelle-pioche et 2 bassines par groupe de 10.
         - SÉCURITÉ : 1 trousse de secours + 1 jerrican d'eau de 10L près du feu.
      
      DÉTECTION DE PÉNURIE :
      Si l'inventaire ne permet pas de couvrir les besoins calculés (pas assez de tentes pour tout le monde, pas de bidon d'eau disponible, etc.), tu DOIS lister ces manques dans le champ "shortages".
    `;

    const prompt = `
      PARAMÈTRES :
      - Lieu : ${params.location}
      - Météo : ${params.weather}
      - Jeunes Filles : ${params.numYouthGirls}
      - Jeunes Garçons : ${params.numYouthBoys}
      - Maîtrise : ${params.numLeaders}
      - Durée : ${numDays} jours
      - Dates : du ${params.startDate.toLocaleDateString()} au ${params.endDate.toLocaleDateString()}

      INVENTAIRE (JSON) :
      ${JSON.stringify(itemsData)}

      RETOURNE EXCLUSIVEMENT UN JSON :
      {
        "recommendations": [{"itemId": "id", "reason": "...", "quantity": 1}],
        "summary": "Résumé global",
        "shortages": [{"category": "Tentes", "missingQuantity": 2, "reason": "Manque de place pour 10 garçons"}]
      }
    `;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    itemId: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    quantity: { type: Type.NUMBER }
                  },
                  required: ["itemId", "reason", "quantity"]
                }
              },
              summary: { type: Type.STRING },
              shortages: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    missingQuantity: { type: Type.NUMBER },
                    reason: { type: Type.STRING }
                  },
                  required: ["category", "missingQuantity", "reason"]
                }
              }
            },
            required: ["recommendations", "summary", "shortages"]
          }
        }
      });

      return JSON.parse(response.text || '{"recommendations":[], "summary":"", "shortages": []}');
    } catch (error) {
      console.error("AI Logistic Error:", error);
      throw error;
    }
  }
};
