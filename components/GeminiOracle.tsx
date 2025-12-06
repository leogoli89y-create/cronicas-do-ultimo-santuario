import React, { useState, useEffect, useRef } from 'react';
import { createLoreChat } from '../services/geminiService';
import { ChatMessage } from '../types';
import { Chat, GenerateContentResponse } from "@google/genai";

interface GeminiOracleProps {
  onClose: () => void;
}

const GeminiOracle: React.FC<GeminiOracleProps> = ({ onClose }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'model', text: 'Eu sou o Guardião das Crônicas. O que desejas saber sobre este mundo amaldiçoado?' }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const chatRef = useRef<Chat | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatRef.current = createLoreChat();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || !chatRef.current) return;

    const userMsg: ChatMessage = { role: 'user', text: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const result: GenerateContentResponse = await chatRef.current.sendMessage({ message: userMsg.text });
      const responseText = result.text;
      
      setMessages(prev => [...prev, { role: 'model', text: responseText || "O abismo está silencioso..." }]);
    } catch (error) {
      setMessages(prev => [...prev, { role: 'model', text: "As estrelas estão nubladas. Não consigo responder agora." }]);
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-void-800 border-2 border-magic-blue w-full max-w-2xl h-[600px] flex flex-col rounded-lg shadow-[0_0_20px_rgba(77,166,255,0.3)]">
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex justify-between items-center bg-void-900">
          <h2 className="text-magic-blue font-game text-xl">Oráculo Gemini</h2>
          <button onClick={onClose} className="text-white hover:text-red-500 text-2xl">&times;</button>
        </div>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] p-3 rounded-lg ${
                msg.role === 'user' 
                  ? 'bg-magic-blue/20 border border-magic-blue/50 text-white' 
                  : 'bg-void-900 border border-purple-500/50 text-gray-200'
              }`}>
                <p className="font-game text-sm leading-relaxed">{msg.text}</p>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-void-900 p-3 rounded-lg">
                <span className="animate-pulse text-magic-blue">Consultando os astros...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-white/10 bg-void-900 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Pergunte sobre a lore ou peça dicas..."
            className="flex-1 bg-black border border-white/20 rounded p-2 text-white font-game focus:outline-none focus:border-magic-blue"
          />
          <button 
            onClick={handleSend}
            disabled={isLoading}
            className="bg-magic-blue hover:bg-blue-600 text-black font-bold py-2 px-6 rounded font-game transition-colors disabled:opacity-50"
          >
            ENVIAR
          </button>
        </div>
      </div>
    </div>
  );
};

export default GeminiOracle;
