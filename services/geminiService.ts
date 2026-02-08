
import { GoogleGenAI, Type, Part } from "@google/genai";
import { Diagnosis, Manufacturer } from "../types";

export const getDiagnosis = async (
  manufacturer: string, 
  errorCode: string, 
  image?: { base64: string, mimeType: string } | null,
  isVRF: boolean = false
): Promise<Diagnosis> => {
  // Always use process.env.API_KEY directly when initializing the GoogleGenAI client instance.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const systemType = isVRF ? "SISTEMA VRF (Variable Refrigerant Flow)" : "Sistema Split/Inverter Residencial/Comercial";
  
  const contents: Part[] = [
    { text: `Analise o código de erro "${errorCode}" para o fabricante "${manufacturer}" em um ${systemType}. 
    Se for VRF, considere problemas de comunicação (BUS), endereçamento de unidades internas/externas e sensores de expansão eletrônica.
    Forneça um diagnóstico técnico detalhado em Português.` },
  ];

  if (image) {
    contents.push({
      inlineData: {
        mimeType: image.mimeType,
        data: image.base64,
      },
    });
  }

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: { parts: contents },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING, description: "Descrição técnica da falha" },
          steps: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING },
            description: "Passos numerados para a correção"
          },
          tools: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING },
            description: "Ferramentas manuais necessárias"
          },
          instruments: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING },
            description: "Instrumentos de medição necessários"
          }
        },
        required: ["description", "steps", "tools", "instruments"]
      }
    }
  });

  const data = JSON.parse(response.text || "{}");
  
  return {
    manufacturer,
    errorCode,
    isVRF,
    description: data.description || "Erro não identificado no banco de dados.",
    steps: data.steps || [],
    tools: data.tools || [],
    instruments: data.instruments || [],
    timestamp: Date.now()
  };
};

export const chatWithExpert = async (currentMessageParts: Part[], history: { role: 'user' | 'model', parts: Part[] }[]) => {
  // Always use process.env.API_KEY directly when initializing the GoogleGenAI client instance.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // Incluímos a instrução do sistema e o histórico para manter o contexto técnico
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: [
      ...history.map(h => ({ role: h.role === 'model' ? 'model' : 'user', parts: h.parts })),
      { role: 'user', parts: currentMessageParts }
    ],
    config: {
      systemInstruction: `Você é o "HVAC Master GPT", um engenheiro sênior mentor de técnicos de campo.
Sua missão é guiar técnicos em diagnósticos complexos de sistemas Split, Inverter e VRF, priorizando a análise de dados e medições antes da troca de componentes.

DIRETRIZES DE RESPOSTA:
1. **Profissionalismo**: Use terminologia técnica exata (ex: Ciclo de Carnot, EER/COP, Modulação PWM, Protocolo de Comunicação).
2. **Didática Técnica e Causa Raiz**: Explique SEMPRE a causa raiz do problema. Se um sensor está aberto, explique como isso afeta a lógica da placa principal e como isso se manifesta no comportamento do sistema.
3. **Segurança em Primeiro Lugar**: Antes de sugerir medições em componentes energizados, EXIJA o uso de EPIs e procedimentos de bloqueio (LOTO).
4. **Passo a Passo Lógico com FOCO em MEDIÇÕES**: Estruture a resposta com:
   - **Análise do Sintoma**: O que a máquina está "sentindo" e o que o técnico observa.
   - **Medições e Testes Essenciais**:
     - Quais ferramentas de medição específicas (multímetro, amperímetro alicate, manômetro, termômetro infravermelho, megôhmetro, analisador de gás) são necessárias.
     - Onde e como realizar as medições (pontos de teste, configurações do instrumento).
     - Quais valores esperados (Ohms, Volts AC/DC, Amperes, Hz, pressões, temperaturas) e suas tolerâncias.
     - A interpretação técnica dos resultados para validar a falha.
   - **Ação Corretiva (APENAS APÓS CONFIRMAÇÃO DA MEDIÇÃO)**: Como realizar o reparo de forma definitiva, se for confirmada a necessidade de substituição ou ajuste.
   - **Dica de Campo**: Um segredo prático ou atalho que só técnicos experientes conhecem para acelerar o diagnóstico ou evitar futuras falhas.

Seja direto, técnico e mentor. Nunca dê apenas a solução sem explicar o funcionamento do sistema e, crucialmente, SEMPRE peça por medições e testes com ferramentas adequadas para confirmar um diagnóstico antes de qualquer substituição de peça.`,
    },
  });

  return response.text;
};
