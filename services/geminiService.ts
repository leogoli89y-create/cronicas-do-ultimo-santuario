import { GoogleGenAI, Chat } from "@google/genai";

const apiKey = process.env.API_KEY || '';

// Initialize client securely
const ai = new GoogleGenAI({ apiKey });

export const createLoreChat = (): Chat => {
  return ai.chats.create({
    model: 'gemini-3-pro-preview',
    config: {
      temperature: 0.9,
      systemInstruction: `Você é o "Guardião das Crônicas", o narrador onisciente de "Crônicas do Último Santuário".
      
      MUNDO:
      O mundo de Aethelgard caiu. O Abismo engoliu tudo. O Último Santuário é uma fortaleza flutuante no vazio.
      
      OS HERÓIS:
      - Mago Arcano (Varian): Busca reescrever a realidade.
      - Cavaleiro (Gareth): O último da Guarda Real, luta por honra.
      - Berserker (Kael): Possuído pela fúria de um demônio que ele matou.
      - Paladino (Lucian): Sua fé é a única luz verdadeira que resta.

      SEU TOM: Sombrio, poético, antigo e misterioso.
      Responda perguntas sobre a história, sobre os monstros (Demônios de Fogo, Lordes do Vazio) ou dê conselhos.
      Se o jogador perguntar "Quem sou eu?", responda baseado no herói que ele escolheu (Mago, Cavaleiro, etc, pergunte se não souber).`
    },
  });
};

export const generateStrategyTip = async (playerClass: string, wave: number): Promise<string> => {
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Contexto: Jogo Roguelite Survival. Personagem: ${playerClass}. Onda Atual: ${wave}.
            Dê uma dica TÁTICA, curta e imperativa (máximo 10 palavras). Ex: "Mova-se constantemente!", "Foque nos chefes!".
            Se for onda > 10, seja mais dramático.`
        });
        return response.text || "Sobreviva.";
    } catch (e) {
        console.error(e);
        return "Não pare de se mover.";
    }
}