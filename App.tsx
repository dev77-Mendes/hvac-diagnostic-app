
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Manufacturer, Diagnosis, ChatMessage } from './types';
import { getDiagnosis, chatWithExpert } from './services/geminiService';
import { Part } from '@google/genai';
import { db } from './firebaseConfig'; // Importa a configuração do Firebase
import { doc, getDoc, setDoc } from "firebase/firestore"; // Importa funções do Firestore

declare global {
  interface Window {
    SpeechRecognition: SpeechRecognitionConstructor;
    webkitSpeechRecognition: SpeechRecognitionConstructor;
  }
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognition;
  prototype: SpeechRecognition;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onaudiostart: ((this: SpeechRecognition, ev: Event) => any) | null;
  onaudioend: ((this: SpeechRecognition, ev: Event) => any) | null;
  onend: ((this: SpeechRecognition, ev: Event) => any) | null;
  onerror: ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => any) | null;
  onnomatch: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => any) | null;
  onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => any) | null;
  onsoundstart: ((this: SpeechRecognition, ev: Event) => any) | null;
  onsoundend: ((this: SpeechRecognition, ev: Event) => any) | null;
  onspeechstart: ((this: SpeechRecognition, ev: Event) => any) | null;
  onspeechend: ((this: SpeechRecognition, ev: Event) => any) | null;
  onstart: ((this: SpeechRecognition, ev: Event) => any) | null;
  abort(): void;
  start(): void;
  stop(): void;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: SpeechRecognitionErrorCode;
  readonly message: string;
}

declare enum SpeechRecognitionErrorCode {
  "no-speech",
  "aborted",
  "audio-capture",
  "network",
  "not-allowed",
  "service-not-allowed",
  "bad-grammar",
  "language-not-supported",
}

const LOADING_MESSAGES = [
  "Iniciando análise termodinâmica...",
  "Consultando diagramas elétricos do fabricante...",
  "Verificando barramento de comunicação...",
  "Analisando histórico de falhas comuns...",
  "Avaliando tensões de entrada e saída...",
  "Calculando superaquecimento ideal...",
  "Cruzando dados com manuais técnicos...",
  "Gerando guia de reparo passo a passo..."
];

const CopyButton = ({ text, label }: { text: string; label?: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy!", err);
    }
  };

  return (
    <button
      onClick={handleCopy}
      type="button"
      title={`Copiar ${label || 'conteúdo'}`}
      className={`flex items-center space-x-2 px-2 py-1 rounded-md transition-all duration-200 ${
        copied 
          ? 'bg-green-500/20 text-green-400 border border-green-500/30' 
          : 'bg-slate-700/50 text-slate-400 hover:text-white hover:bg-slate-700 border border-transparent'
      }`}
    >
      <i className={`fas ${copied ? 'fa-check' : 'fa-copy'} text-[10px]`}></i>
      <span className="text-[10px] font-bold uppercase tracking-wider">{copied ? 'Copiado!' : 'Copiar'}</span>
    </button>
  );
};

const Header = () => (
  <header className="bg-slate-800 border-b border-slate-700 p-6 sticky top-0 z-50 shadow-lg">
    <div className="max-w-4xl mx-auto flex items-center justify-between">
      <div className="flex items-center space-x-3">
        <div className="bg-orange-500 p-2 rounded-lg shadow-inner">
          <i className="fas fa-snowflake text-white text-xl"></i>
        </div>
        <h1 className="text-2xl font-extrabold text-white tracking-tight">
          HVAC<span className="text-orange-500">PRO</span>
        </h1>
      </div>
      <div className="hidden md:block">
        <span className="text-slate-400 text-sm font-semibold uppercase tracking-widest">Diagnóstico IA</span>
      </div>
    </div>
  </header>
);

const Footer = () => (
  <footer className="p-8 text-center text-slate-500 text-sm border-t border-slate-800 mt-12">
    <p>&copy; 2024 HVAC Pro Diagnostic. Modo Offline Ativo.</p>
  </footer>
);

const LoadingOverlay = ({ active }: { active: boolean }) => {
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    if (!active) return;
    const interval = setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2500);
    return () => clearInterval(interval);
  }, [active]);

  if (!active) return null;

  return (
    <div className="fixed inset-0 z-[150] bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-300">
      <div className="relative w-48 h-48 mb-8">
        <div className="absolute inset-0 border-4 border-orange-500/20 rounded-full"></div>
        <div className="absolute inset-0 border-4 border-transparent border-t-orange-500 rounded-full animate-spin"></div>
        <div className="absolute inset-4 border-2 border-blue-500/10 rounded-full"></div>
        <div className="absolute inset-4 border-2 border-transparent border-b-blue-400 rounded-full animate-[spin_3s_linear_infinite_reverse]"></div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="bg-slate-800 p-6 rounded-full shadow-2xl shadow-orange-500/20 border border-slate-700 animate-pulse">
            <i className="fas fa-microchip text-4xl text-orange-500"></i>
          </div>
        </div>
        <div className="absolute top-0 left-0 w-full h-1 bg-orange-500/40 blur-sm shadow-[0_0_15px_rgba(249,115,22,0.5)] animate-[bounce_2s_ease-in-out_infinite]"></div>
      </div>
      <div className="space-y-4 max-w-sm">
        <h3 className="text-2xl font-bold text-white tracking-tight">Processando Diagnóstico</h3>
        <p className="text-orange-400 font-mono text-sm h-6 overflow-hidden transition-all duration-500 flex items-center justify-center">
          <i className="fas fa-terminal mr-2 text-xs opacity-50"></i>
          {LOADING_MESSAGES[msgIndex]}
        </p>
        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden border border-slate-700">
          <div className="bg-orange-500 h-full w-2/3 rounded-full animate-[loading_2s_ease-in-out_infinite] shadow-[0_0_8px_rgba(249,115,22,0.8)]"></div>
        </div>
        <p className="text-slate-500 text-xs uppercase tracking-widest font-semibold pt-4">Inteligência Artificial Ativa</p>
      </div>
    </div>
  );
};

const NetworkStatusIndicator = ({ isOnline }: { isOnline: boolean }) => (
  <div className={`fixed bottom-4 left-4 z-[100] px-4 py-2 rounded-full text-xs font-semibold flex items-center space-x-2 transition-all duration-300 shadow-lg ${
    isOnline 
      ? 'bg-green-600/20 text-green-400 border border-green-500/30' 
      : 'bg-red-600/20 text-red-400 border border-red-500/30'
  }`}>
    <i className={`fas ${isOnline ? 'fa-wifi' : 'fa-cloud-meatball'} ${isOnline ? 'text-green-500' : 'text-red-500'}`}></i>
    <span>{isOnline ? 'Online' : 'Offline'}</span>
  </div>
);

// New Toast Notification Component (REPLACED)
const ToastNotification = ({ message, type, onClose }: { message: string; type: 'success' | 'error' | 'info'; onClose: () => void }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000); // Auto-hide after 3 seconds
    return () => clearTimeout(timer);
  }, [onClose]);

  const colors = {
    success: 'bg-green-600',
    error: 'bg-red-600',
    info: 'bg-blue-600'
  };

  return (
    <div className={`fixed bottom-4 right-4 z-[1000] ${colors[type]}/90 border border-${type}-500 text-white px-6 py-3 rounded-xl shadow-xl font-bold animate-in slide-in-from-bottom-full fade-in duration-300`} role="alert">
      <div className="flex items-center space-x-2">
        {type === 'success' && <i className="fas fa-check-circle text-lg"></i>}
        {type === 'error' && <i className="fas fa-exclamation-triangle text-lg"></i>}
        {type === 'info' && <i className="fas fa-info-circle text-lg"></i>}
        <span>{message}</span>
        <button onClick={onClose} className="ml-2 text-white hover:text-gray-200">
          <i className="fas fa-times text-sm"></i>
        </button>
      </div>
    </div>
  );
};

export default function App() {
  // Estados do Sistema para Autenticação
  const [email, setEmail] = useState('');
  const [autorizado, setAutorizado] = useState(false);
  const [carregandoAcesso, setCarregandoAcesso] = useState(false);

  const [manufacturer, setManufacturer] = useState<string>('');
  const [customManufacturer, setCustomManufacturer] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [isVRF, setIsVRF] = useState(false);
  const [loading, setLoading] = useState(false);
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [history, setHistory] = useState<Diagnosis[]>([]);
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [userInput, setUserInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showImageInputModal, setShowImageInputModal] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [attachedImage, setAttachedImage] = useState<{ src: string, base64: string, mimeType: string } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const finalRecognizedTextRef = useRef<string>(''); 
  const [showClearHistoryConfirm, setShowClearHistoryConfirm] = useState(false); // Novo estado para o modal de confirmação
  const [showDiagnosisImageModal, setShowDiagnosisImageModal] = useState(false);
  const [diagnosisImage, setDiagnosisImage] = useState<{ src: string, base64: string, mimeType: string } | null>(null);
  const diagnosisVideoRef = useRef<HTMLVideoElement>(null);
  const diagnosisCanvasRef = useRef<HTMLCanvasElement>(null);
  const [diagnosisCameraStream, setDiagnosisCameraStream] = useState<MediaStream | null>(null);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info'; visible: boolean }>({ message: '', type: 'info', visible: false });

  // Function to trigger a toast notification (UPDATED to use new component logic)
  const triggerToast = useCallback((message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type, visible: true });
  }, []);

  const hideToast = useCallback(() => {
    setToast(prev => ({ ...prev, visible: false }));
  }, []);

  // Função para verificar acesso no Firebase
  const verificarAcesso = async () => {
    if (!isOnline) {
      triggerToast("Você está offline. Verifique sua conexão para acessar o sistema.", "error");
      return;
    }
    if (!email.includes('@')) {
      triggerToast("Insira um e-mail válido.", "error");
      return;
    }
    setCarregandoAcesso(true);
    try {
      const docRef = doc(db, "usuarios", email.toLowerCase().trim());
      const docSnap = await getDoc(docRef);

      if (docSnap.exists() && docSnap.data().status === 'ativo') {
        setAutorizado(true);
        triggerToast("Acesso liberado!", "success");
      } else {
        triggerToast("Assinatura não encontrada.", "error");
      }
    } catch (error) {
      console.error("Erro Firebase:", error);
      triggerToast("Erro ao conectar no banco de dados. Verifique sua conexão ou configuração do Firebase.", "error");
    }
    setCarregandoAcesso(false);
  };

  // Função de Debug para liberar acesso rápido
  const liberarTesteManual = async () => {
    if (!isOnline) {
      triggerToast("Você está offline. Conecte-se para liberar o acesso de debug.", "error");
      return;
    }
    if (!email) {
        triggerToast("Digite um e-mail primeiro.", "info");
        return;
    }
    try {
      await setDoc(doc(db, "usuarios", email.toLowerCase().trim()), {
        status: "ativo",
        dataCriacao: new Date().toISOString()
      });
      setAutorizado(true);
      triggerToast("Acesso liberado via Debug!", "success");
    } catch (e) {
      console.error("Erro Firebase Debug:", e);
      triggerToast("Erro ao gravar no Firebase. Verifique a configuração.", "error");
    }
  };

  // Função para limpar o histórico de diagnósticos (NOVA)
  const handleClearHistory = () => {
    setHistory([]);
    localStorage.removeItem('hvac_history');
    setShowClearHistoryConfirm(false);
    triggerToast("Histórico de diagnósticos limpo!", "success");
  };

  useEffect(() => {    
    const saved = localStorage.getItem('hvac_history');
    if (saved) {
      try { setHistory(JSON.parse(saved)); } catch (e) { console.error(e); }
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => {
      setIsOnline(false);
      triggerToast("Você ficou offline. Algumas funcionalidades podem não estar disponíveis.", "info");
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [triggerToast]);

  const handleRestartDiagnosis = () => {
    setDiagnosis(null);
    setManufacturer('');
    setCustomManufacturer('');
    setErrorCode('');
    setIsVRF(false);
    setDiagnosisImage(null);
    triggerToast("Diagnóstico reiniciado. Insira os novos dados.", "info");
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalManufacturer = manufacturer === Manufacturer.OTHER ? customManufacturer : manufacturer;
    if (!isOnline) {
      triggerToast("Você está offline. Verifique sua conexão para realizar a análise.", "error");
      return;
    }
    if (!finalManufacturer || !errorCode) return;

    setLoading(true);
    setDiagnosis(null);
    try {
      const result = await getDiagnosis(finalManufacturer, errorCode, diagnosisImage, isVRF);
      setDiagnosis(result);
      const updated = [result, ...history].slice(0, 50); // Mantém os 50 últimos diagnósticos
      setHistory(updated);
      localStorage.setItem('hvac_history', JSON.stringify(updated));
      setDiagnosisImage(null);
      triggerToast("Diagnóstico realizado com sucesso!", "success");
    } catch (error) {
      console.error(error);
      triggerToast("Erro ao realizar análise. Tente novamente.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChatWithContext = () => {
    if (!isOnline) {
      triggerToast("Você está offline. Verifique sua conexão para iniciar o chat.", "error");
      return;
    }
    setShowChat(true);
    if (diagnosis) {
      setChatMessages([{
        role: 'assistant',
        content: `Saudações técnico. Analisei o erro ${diagnosis.errorCode} (${diagnosis.manufacturer}) no sistema ${diagnosis.isVRF ? 'VRF' : 'Inverter'}. 
        
Estou pronto para guiá-lo pelos testes de componentes e medições de sensores. O que deseja aprofundar primeiro? 

Lembre-se: Sempre desenergize o equipamento antes de realizar medições de continuidade ou tocar em placas eletrônicas.`,
        timestamp: Date.now()
      }]);
    } else {
      setChatMessages([{ role: 'assistant', content: "Olá! Sou o HVAC Master GPT. Como posso auxiliar seu diagnóstico hoje?", timestamp: Date.now() }]);
    }
  };

  const handleSendMessage = async (e: React.FormEvent, predefinedMessage?: string) => {
    e.preventDefault();
    const messageContent = predefinedMessage || userInput;
    if (!isOnline) {
      triggerToast("Você está offline. Verifique sua conexão para enviar mensagens.", "error");
      return;
    }
    if ((!messageContent.trim() && !attachedImage) || chatLoading) return;

    const currentTimestamp = Date.now();
    const newUserMessage: ChatMessage = { role: 'user', content: messageContent, timestamp: currentTimestamp };
    
    // Atualiza a UI imediatamente
    setChatMessages(prev => [...prev, newUserMessage]);
    setUserInput('');
    setChatLoading(true);

    try {
      // Prepara as partes da mensagem atual (Texto + Imagem se houver)
      const currentParts: Part[] = [];
      if (attachedImage) {
        currentParts.push({ inlineData: { mimeType: attachedImage.mimeType, data: attachedImage.base64 } });
      }
      if (messageContent.trim()) {
        currentParts.push({ text: messageContent });
      }

      // Prepara o histórico para o Gemini Service (formatado como esperado pela API)
      const formattedHistory = chatMessages.map(msg => ({
        role: msg.role === 'assistant' ? 'model' as const : 'user' as const,
        parts: [{ text: msg.content }]
      }));

      // Limpa a imagem anexada após o envio
      setAttachedImage(null);

      const responseText = await chatWithExpert(currentParts, formattedHistory);
      
      setChatMessages(prev => [...prev, { 
        role: 'assistant', 
        content: responseText || "Técnico, não consegui processar sua dúvida. Por favor, reformule.", 
        timestamp: Date.now() 
      }]);
    } catch (err) {
      console.error(err);
      triggerToast("ERRO: Não consegui contatar o servidor. Tente novamente.", "error");
      setChatMessages(prev => [...prev, { 
        role: 'assistant', 
        content: "ERRO DE COMUNICAÇÃO: Não consegui contatar o servidor. Verifique sua conexão.", 
        timestamp: Date.now() 
      }]);
    } finally {
      setChatLoading(false);
    }
  };

  const startCamera = async (isDiagnosisContext: boolean = false) => {
    if (!isOnline) {
      triggerToast("Você está offline. A câmera requer conexão para anexar imagens.", "error");
      return;
    }
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (isDiagnosisContext) {
        setDiagnosisCameraStream(mediaStream);
        if (diagnosisVideoRef.current) { diagnosisVideoRef.current.srcObject = mediaStream; diagnosisVideoRef.current.play(); }
      } else {
        setStream(mediaStream);
        if (videoRef.current) { videoRef.current.srcObject = mediaStream; videoRef.current.play(); }
      }
    } catch (err) {
      console.error("Erro ao acessar câmera:", err);
      triggerToast("Câmera indisponível ou permissão negada.", "error");
    }
  };

  const stopCamera = (isDiagnosisContext: boolean = false) => {
    if (isDiagnosisContext && diagnosisCameraStream) { diagnosisCameraStream.getTracks().forEach(t => t.stop()); setDiagnosisCameraStream(null); }
    else if (!isDiagnosisContext && stream) { stream.getTracks().forEach(t => t.stop()); setStream(null); }
  };

  const takePhoto = (isDiag: boolean) => {
    const v = isDiag ? diagnosisVideoRef : videoRef;
    const c = isDiag ? diagnosisCanvasRef : canvasRef;
    if (v.current && c.current) {
      c.current.width = v.current.videoWidth;
      c.current.height = v.current.videoHeight;
      const ctx = c.current.getContext('2d');
      ctx?.drawImage(v.current, 0, 0);
      const dataUrl = c.current.toDataURL('image/jpeg', 0.8);
      const base64 = dataUrl.split(',')[1];
      if (isDiag) setDiagnosisImage({ src: dataUrl, base64, mimeType: 'image/jpeg' });
      else setAttachedImage({ src: dataUrl, base64, mimeType: 'image/jpeg' });
      isDiag ? setShowDiagnosisImageModal(false) : setShowImageInputModal(false);
      stopCamera(isDiag);
      triggerToast("Foto capturada!", "success");
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, isDiag: boolean) => {
    const file = e.target.files?.[0];
    if (file) {
      const r = new FileReader();
      r.onloadend = () => {
        const base64 = (r.result as string).split(',')[1];
        if (isDiag) setDiagnosisImage({ src: r.result as string, base64, mimeType: file.type });
        else setAttachedImage({ src: r.result as string, base64, mimeType: file.type });
        isDiag ? setShowDiagnosisImageModal(false) : setShowImageInputModal(false);
        triggerToast("Imagem anexada!", "success");
      };
      r.readAsDataURL(file);
    }
  };

  const startSpeechRecognition = useCallback(() => {
    if (!isOnline) {
      triggerToast("Você está offline. O reconhecimento de voz requer conexão.", "error");
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      triggerToast("Seu navegador não suporta reconhecimento de voz.", "error");
      return;
    }
    const rec = new SR();
    rec.lang = 'pt-BR';
    rec.continuous = false; // Define para parar automaticamente após uma pausa
    rec.interimResults = false; // Apenas resultados finais
    
    rec.onstart = () => { 
      setIsRecording(true); 
      finalRecognizedTextRef.current = ''; // Reseta o texto final
      triggerToast("Ouvindo...", "info");
    };
    rec.onresult = (e) => { 
      const transcript = e.results[0][0].transcript;
      finalRecognizedTextRef.current += transcript; // Acumula o resultado final
      setUserInput(finalRecognizedTextRef.current); // Atualiza o input com o texto acumulado
    };
    rec.onerror = (event) => {
      console.error("Erro no reconhecimento de voz:", event.error);
      triggerToast(`Erro de voz: ${event.error}`, "error");
      setIsRecording(false);
    };
    rec.onend = () => { 
      setIsRecording(false); 
      triggerToast("Reconhecimento de voz finalizado.", "info");
      if (finalRecognizedTextRef.current.trim()) {
        handleSendMessage(new Event('submit') as any, finalRecognizedTextRef.current);
      }
    };
    rec.start();
  }, [isOnline, triggerToast, handleSendMessage]);

  const stopSpeechRecognition = useCallback(() => {
    if (recognitionRef.current && isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
      triggerToast("Reconhecimento de voz parado.", "info");
    }
  }, [isRecording, triggerToast]);

  const handleClearChat = () => {
    setChatMessages([]);
    triggerToast("Histórico do chat limpo!", "info");
  };

  // --- TELA DE LOGIN ---
  if (!autorizado) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0f172a] p-4 font-sans">
        {toast.visible && <ToastNotification message={toast.message} type={toast.type} onClose={hideToast} />}
        
        <div className="bg-slate-800 border border-slate-700 p-8 rounded-3xl shadow-2xl max-w-md w-full text-center">
          <div className="flex items-center justify-center space-x-3 mb-8">
            <div className="bg-orange-500 p-3 rounded-xl">
              <i className="fas fa-snowflake text-white text-2xl"></i>
            </div>
            <h1 className="text-3xl font-black text-white italic">HVAC<span className="text-orange-500">PRO</span></h1>
          </div>
          
          <h2 className="text-xl font-bold text-white mb-2">Área do Técnico</h2>
          <p className="text-slate-400 text-sm mb-6">Identifique-se para acessar o diagnóstico IA.</p>
          
          <input 
            type="email" 
            placeholder="Seu e-mail de assinante" 
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl p-4 text-white outline-none focus:ring-2 focus:ring-orange-500 mb-4 transition-all"
          />
          
          <button 
            onClick={verificarAcesso}
            disabled={carregandoAcesso || !email.includes('@')} // Desabilita se o email não for válido ou estiver carregando
            className="w-full bg-orange-500 hover:bg-orange-600 text-white font-black py-4 rounded-xl shadow-lg transition-all mb-4 active:scale-95 disabled:opacity-50"
          >
            {carregandoAcesso ? 'VERIFICANDO...' : 'ACESSAR SISTEMA'}
          </button>

          <div className="border-t border-slate-700 pt-6 mt-2">
            <p className="text-slate-500 text-xs font-bold uppercase mb-4">Ainda não é assinante?</p>
            <a href="https://buy.stripe.com/8x2dRa6w12lQ2X8fV1f3a00" target="_blank" rel="noreferrer">
              <button className="w-full bg-slate-700 hover:bg-slate-600 text-white py-3 rounded-xl text-sm font-bold transition-all">
                ASSINAR PLANO PREMIUM
              </button>
            </a>
          </div>
          
        </div>
      </div>
    );
  }

  // --- CONTEÚDO PRINCIPAL DO APP (só é renderizado se autorizado) ---
  return (
    <div className="min-h-screen flex flex-col vibrant-gradient text-slate-200">
      <Header />
      <LoadingOverlay active={loading} />

      <main className="flex-grow container mx-auto px-4 py-8 max-w-4xl">
        {/* Seção de Diagnóstico */}
        <section id="step-manufacturer" className="bg-slate-800 rounded-2xl shadow-2xl p-6 md:p-10 border border-slate-700 mb-8">
          <h2 className="text-xl font-bold mb-6 text-white flex items-center">
            <i className="fas fa-microchip text-orange-500 mr-3"></i>Novo Diagnóstico
          </h2>
          <form onSubmit={handleAnalyze} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Fabricante</label>
              <select value={manufacturer} onChange={e => setManufacturer(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-xl p-4 text-white outline-none focus:ring-2 focus:ring-orange-500" required>
                <option value="">Selecione...</option>
                {Object.values(Manufacturer).map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div id="step-vrf" className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Tipo de Sistema</label>
              <div className="grid grid-cols-2 gap-2 h-[58px]">
                <button type="button" onClick={() => setIsVRF(false)} className={`rounded-xl border-2 transition-all flex flex-col items-center justify-center ${!isVRF ? 'border-orange-500 bg-orange-500/10' : 'border-slate-700 bg-slate-900 opacity-50'}`}>
                  <i className="fas fa-home text-sm"></i><span className="text-[10px] font-bold">INVERTER</span>
                </button>
                <button type="button" onClick={() => setIsVRF(true)} className={`rounded-xl border-2 transition-all flex flex-col items-center justify-center ${isVRF ? 'border-blue-500 bg-blue-500/10' : 'border-slate-700 bg-slate-900 opacity-50'}`}>
                  <i className="fas fa-building text-sm"></i><span className="text-[10px] font-bold">VRF</span>
                </button>
              </div>
            </div>
            <div id="step-error-code" className="md:col-span-2 space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Código de Erro</label>
              <div className="relative">
                <input type="text" value={errorCode} onChange={e => setErrorCode(e.target.value.toUpperCase())} placeholder="Ex: CH05, E1..." className="w-full bg-slate-900 border border-slate-700 rounded-xl p-4 pr-14 text-white outline-none focus:ring-2 focus:ring-orange-500" required />
                <button type="button" onClick={() => setShowDiagnosisImageModal(true)} className={`absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg ${diagnosisImage ? 'bg-blue-600' : 'bg-slate-700'}`}><i className="fas fa-camera"></i></button>
              </div>
            </div>
            <button id="step-analyze" type="submit" disabled={loading} className="md:col-span-2 bg-orange-500 hover:bg-orange-600 text-white font-black py-4 rounded-xl shadow-lg transition-transform active:scale-95 disabled:opacity-50 flex items-center justify-center space-x-2">
              {loading && <i className="fas fa-spinner fa-spin mr-2"></i>}
              <span>{loading ? 'ANALISANDO...' : 'ANALISAR AGORA'}</span>
            </button>
          </form>
        </section>

        {/* Resultado do Diagnóstico */}
        {diagnosis && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-6 mb-12">
            <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl relative">
              <div className="absolute top-0 left-0 w-1.5 h-full bg-orange-500"></div>
              <div className="p-6 border-b border-slate-700 bg-slate-900/40 flex justify-between items-center">
                <div>
                  <h3 className="text-2xl font-black text-white">{diagnosis.errorCode} - {diagnosis.manufacturer}</h3>
                  <span className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em]">{diagnosis.isVRF ? 'SISTEMA VRF' : 'SISTEMA INVERTER'}</span>
                </div>
                <CopyButton text={diagnosis.description} label="Diagnóstico" />
              </div>
              <div className="p-8 space-y-8">
                <div>
                  <h4 className="text-slate-500 font-bold text-xs uppercase mb-3 tracking-widest flex items-center"><i className="fas fa-info-circle mr-2"></i>Descrição do Defeito</h4>
                  <p className="text-lg text-slate-100 font-medium leading-relaxed">{diagnosis.description}</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div className="space-y-4">
                    <h4 className="text-orange-500 font-bold text-xs uppercase tracking-widest flex items-center"><i className="fas fa-tools mr-2"></i>Plano de Reparo</h4>
                    <ul className="space-y-3">
                      {diagnosis.steps.map((s, i) => (
                        <li key={i} className="bg-slate-900/50 p-4 rounded-xl border border-slate-700 flex items-start group">
                          <span className="w-6 h-6 bg-slate-800 text-orange-500 text-[10px] flex items-center justify-center rounded-lg mr-4 mt-0.5 border border-slate-700 font-black">{i+1}</span>
                          <span className="text-sm text-slate-300 font-medium leading-snug">{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-8">
                    <div>
                      <h4 className="text-slate-500 font-bold text-xs uppercase mb-4 tracking-widest"><i className="fas fa-wrench mr-2"></i>Ferramental</h4>
                      <div className="flex flex-wrap gap-2">
                        {diagnosis.tools.map((t, i) => <span key={i} className="bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-700 text-[10px] font-bold">{t}</span>)}
                      </div>
                    </div>
                    <div>
                      <h4 className="text-blue-400 font-bold text-xs uppercase mb-4 tracking-widest"><i className="fas fa-bolt mr-2"></i>Medições Críticas</h4>
                      <div className="flex flex-wrap gap-2">
                        {diagnosis.instruments.map((instr, i) => <span key={i} className="bg-blue-900/20 px-3 py-1.5 rounded-lg border border-blue-500/30 text-[10px] font-bold text-blue-300">{instr}</span>)}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col md:flex-row gap-4 mt-8">
                  <button id="step-chat-button" onClick={handleOpenChatWithContext} className="flex-grow bg-slate-900 border border-slate-700 py-5 rounded-2xl font-black text-white hover:border-orange-500 transition-all flex items-center justify-center space-x-3 shadow-xl">
                    <i className="fas fa-comment-dots text-orange-500"></i><span>CONSULTAR MENTOR SÊNIOR IA</span>
                  </button>
                  <button onClick={handleRestartDiagnosis} className="flex-grow bg-blue-700/50 border border-blue-600/50 py-5 rounded-2xl font-black text-white hover:border-blue-500 transition-all flex items-center justify-center space-x-3 shadow-xl">
                    <i className="fas fa-redo-alt text-blue-300"></i><span>NOVO DIAGNÓSTICO</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Histórico */}
        {history.length > 0 && !diagnosis && (
          <section id="step-history" className="space-y-4">
            <div className="flex justify-between items-center px-1 mb-4">
              <h3 className="text-slate-500 font-bold text-[10px] uppercase tracking-widest flex items-center"><i className="fas fa-history mr-2"></i>HISTÓRICO RECENTE</h3>
              {history.length > 0 && (
                <button
                  onClick={() => setShowClearHistoryConfirm(true)}
                  className="text-slate-600 hover:text-red-400 text-xs font-bold uppercase transition-colors duration-200"
                  title="Limpar todo o histórico de diagnósticos"
                  aria-label="Limpar histórico"
                >
                  <i className="fas fa-trash-alt mr-1"></i> Limpar
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {history.map((h, i) => (
                <div key={i} onClick={() => setDiagnosis(h)} className="bg-slate-800/40 border border-slate-700 p-5 rounded-2xl flex items-center justify-between cursor-pointer hover:bg-slate-800 transition-all group">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 bg-slate-900 rounded-xl flex items-center justify-center border border-slate-700 group-hover:border-orange-500/40"><span className="text-orange-500 font-black text-sm">{h.errorCode}</span></div>
                    <div><span className="text-[10px] font-black text-slate-500 block">{h.manufacturer}</span><span className="text-sm font-bold text-white line-clamp-1">{h.description}</span></div>
                  </div>
                  <i className="fas fa-chevron-right text-slate-700 group-hover:text-orange-500"></i>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Chat de Suporte */}
      {showChat && (
        <div className="fixed inset-0 z-[200] flex items-end md:items-center justify-center bg-slate-950/90 backdrop-blur-sm p-0 md:p-6 animate-in fade-in duration-300">
          <div className="bg-slate-800 w-full max-w-2xl h-full md:h-[80vh] flex flex-col rounded-t-3xl md:rounded-3xl shadow-2xl border border-slate-700 overflow-hidden">
            <div className="p-5 border-b border-slate-700 flex justify-between items-center bg-slate-900/50">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-slate-700 rounded-xl flex items-center justify-center border border-slate-600"><i className="fas fa-user-shield text-orange-500"></i></div>
                <div><h3 className="font-black text-white text-sm leading-tight">HVAC Mentor GPT</h3><span className="text-[9px] text-green-500 font-black uppercase">Engenheiro Sênior Online</span></div>
              </div>
              <div className="flex items-center space-x-2">
                <button 
                  onClick={handleClearChat} 
                  className="text-slate-400 hover:text-red-400 p-2 transition-colors duration-200"
                  title="Limpar Histórico do Chat"
                  aria-label="Limpar Histórico do Chat"
                >
                  <i className="fas fa-trash-alt text-lg"></i>
                </button>
                <button onClick={() => setShowChat(false)} className="text-slate-500 hover:text-white p-2"><i className="fas fa-times text-xl"></i></button>
              </div>
            </div>
            <div className="flex-grow overflow-y-auto p-6 space-y-8 bg-slate-800/20 scroll-smooth">
              {chatMessages.map((m, i) => (
                <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} space-y-2`}>
                  <div className={`max-w-[90%] p-5 rounded-2xl text-sm font-medium shadow-lg leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'bg-orange-500 text-white rounded-tr-none' : 'bg-slate-700 text-slate-100 rounded-tl-none border border-slate-600'}`}>{m.content}</div>
                  <span className="text-[10px] text-slate-500 font-bold px-1 uppercase tracking-tighter">{m.role === 'assistant' ? 'Mentor' : 'Técnico'} • {new Date(m.timestamp).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</span>
                </div>
              ))}
              {chatLoading && <div className="flex space-x-1.5 p-4 animate-pulse"><div className="w-2 h-2 bg-orange-500 rounded-full"></div><div className="w-2 h-2 bg-orange-500 rounded-full"></div><div className="w-2 h-2 bg-orange-500 rounded-full"></div></div>}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={handleSendMessage} className="p-4 bg-slate-900/80 border-t border-slate-700 flex items-center space-x-3">
              {attachedImage && <div className="relative w-16 h-16 rounded-lg overflow-hidden border-2 border-orange-500 shrink-0"><img src={attachedImage.src} className="w-full h-full object-cover" /><button type="button" onClick={() => setAttachedImage(null)} className="absolute top-0 right-0 bg-red-600 text-white w-5 h-5 flex items-center justify-center rounded-bl-lg"><i className="fas fa-times text-[10px]"></i></button></div>}
              <button type="button" onClick={() => setShowImageInputModal(true)} className="w-12 h-12 rounded-xl bg-slate-700 text-slate-300 flex items-center justify-center shrink-0"><i className="fas fa-camera"></i></button>
              <button type="button" onClick={startSpeechRecognition} className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${isRecording ? 'bg-red-600 animate-pulse' : 'bg-blue-600'}`}><i className="fas fa-microphone"></i></button>
              <input type="text" value={userInput} onChange={e => setUserInput(e.target.value)} placeholder="Tire uma dúvida técnica..." className="flex-grow bg-slate-800 border border-slate-700 rounded-xl px-5 py-3.5 text-sm outline-none focus:ring-1 focus:ring-orange-500 text-white" />
              <button type="submit" disabled={chatLoading || (!userInput.trim() && !attachedImage)} className="w-12 h-12 bg-orange-500 rounded-xl flex items-center justify-center shadow-lg active:scale-90 transition-transform shrink-0 disabled:opacity-50"><i className="fas fa-paper-plane"></i></button>
            </form>
          </div>
        </div>
      )}

      {/* Modais de Câmera */}
      {(showImageInputModal || showDiagnosisImageModal) && (
        <div className="fixed inset-0 z-[300] bg-slate-950/95 flex items-center justify-center p-4">
          <div className="bg-slate-800 w-full max-w-lg rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
            <div className="p-5 border-b border-slate-700 flex justify-between items-center">
              <h3 className="font-bold text-white uppercase text-xs tracking-widest">Capturar Evidência</h3>
              <button onClick={() => { setShowImageInputModal(false); setShowDiagnosisImageModal(false); stopCamera(showDiagnosisImageModal); }}><i className="fas fa-times text-xl"></i></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="h-64 bg-black rounded-2xl overflow-hidden flex items-center justify-center border border-slate-700">
                {(showDiagnosisImageModal ? diagnosisCameraStream : stream) ? <video ref={showDiagnosisImageModal ? diagnosisVideoRef : videoRef} className="w-full h-full object-cover" autoPlay playsInline muted /> : <i className="fas fa-video-slash text-slate-700 text-4xl"></i>}
                <canvas ref={showDiagnosisImageModal ? diagnosisCanvasRef : canvasRef} className="hidden" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <button onClick={() => startCamera(showDiagnosisImageModal)} className="bg-blue-600 p-4 rounded-xl flex flex-col items-center justify-center space-y-1"><i className="fas fa-video"></i><span className="text-[9px] font-bold">CÂMERA</span></button>
                <button onClick={() => takePhoto(showDiagnosisImageModal)} className="bg-orange-500 p-4 rounded-xl flex flex-col items-center justify-center space-y-1"><i className="fas fa-camera"></i><span className="text-[9px] font-bold">FOTO</span></button>
                <label className="bg-slate-700 p-4 rounded-xl flex flex-col items-center justify-center space-y-1 cursor-pointer"><i className="fas fa-images"></i><span className="text-[9px] font-bold">GALERIA</span><input type="file" className="hidden" accept="image/*" onChange={e => handleImageUpload(e, showDiagnosisImageModal)} /></label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Limpar Histórico (NOVO) */}
      {showClearHistoryConfirm && (
        <div className="fixed inset-0 z-[400] bg-slate-950/95 flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-slate-800 w-full max-w-sm rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
            <div className="p-5 border-b border-slate-700 flex justify-between items-center">
              <h3 className="font-bold text-white uppercase text-xs tracking-widest">Confirmar Limpeza</h3>
              <button onClick={() => setShowClearHistoryConfirm(false)} className="text-slate-500 hover:text-white p-2"><i className="fas fa-times text-xl"></i></button>
            </div>
            <div className="p-6 text-center space-y-6">
              <p className="text-lg text-slate-300">Tem certeza que deseja limpar todo o histórico de diagnósticos?</p>
              <p className="text-sm text-slate-500">Esta ação não poderá ser desfeita.</p>
              <div className="flex gap-4 pt-4">
                <button
                  onClick={() => setShowClearHistoryConfirm(false)}
                  className="flex-grow bg-slate-700 hover:bg-slate-600 text-white font-bold py-3 rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleClearHistory}
                  className="flex-grow bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-xl transition-all"
                >
                  <i className="fas fa-trash-alt mr-2"></i> Limpar Histórico
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
      <NetworkStatusIndicator isOnline={isOnline} />
      {toast.visible && <ToastNotification message={toast.message} type={toast.type} onClose={hideToast} />}
    </div>
  );
}
