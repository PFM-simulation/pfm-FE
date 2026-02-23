'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Send, Bot, User, Loader2, Sparkles, Cpu, StopCircle } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

const PFM_LLM_URL = process.env.NEXT_PUBLIC_PFM_LLM_URL || 'https://pfm.cmsl-kookmin.com';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export function Simulation2Page() {
  const { t } = useLanguage();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const examplePrompts = [
    "Al-Si 합금의 응고 시뮬레이션을 위한 입력 파라미터를 생성해주세요.",
    "Phase-field 모델에서 계면 두께의 물리적 의미를 설명해주세요.",
    "덴드라이트 성장 시뮬레이션에서 비등방성 계수의 영향은?",
    "AA_PFM_input.TXT 파일 형식을 설명해주세요."
  ];

  // Server health check
  useEffect(() => {
    const checkServer = async () => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(`${PFM_LLM_URL}/health`, { signal: controller.signal });
        clearTimeout(timeout);
        setServerStatus(res.ok ? 'online' : 'offline');
      } catch {
        setServerStatus('offline');
      }
    };
    checkServer();
    const interval = setInterval(checkServer, 30000);
    return () => clearInterval(interval);
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [messages]);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const sendMessage = async (messageContent?: string) => {
    const content = messageContent || input.trim();
    if (!content) return;

    const userMessage: Message = { role: 'user', content, timestamp: new Date() };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setIsStreaming(false);
    setError(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch(`${PFM_LLM_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: '/models/llm/Meta-Llama-3.1-70B-Instruct-AWQ-INT4',
          messages: [
            {
              role: 'system',
              content: `You are a PFM (Phase-Field Modeling) simulation expert assistant.
You help users with:
1. Generating simulation input parameters for AA_PFM_input.TXT files
2. Explaining phase-field modeling concepts
3. Troubleshooting simulation issues
4. Optimizing simulation parameters for specific alloy systems

When generating input files, provide well-formatted parameter values with explanations.
Respond in the same language as the user's query.`
            },
            ...messages.map(m => ({ role: m.role, content: m.content })),
            { role: 'user', content }
          ],
          max_tokens: 2048,
          temperature: 0.7,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`서버 오류: ${response.status} ${response.statusText}`);
      }

      setIsStreaming(true);
      setServerStatus('online');

      // Add empty assistant message that we'll stream into
      const assistantMessage: Message = { role: 'assistant', content: '', timestamp: new Date() };
      setMessages(prev => [...prev, assistantMessage]);

      const reader = response.body?.getReader();
      if (!reader) throw new Error('스트리밍을 시작할 수 없습니다.');

      const decoder = new TextDecoder();
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          const data = trimmed.slice(6);
          if (data === '[DONE]') break;

          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              accumulated += delta;
              const current = accumulated;
              setMessages(prev => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last && last.role === 'assistant') {
                  updated[updated.length - 1] = { ...last, content: current };
                }
                return updated;
              });
            }
          } catch {
            // Skip malformed SSE chunks
          }
        }
      }

      // Ensure final content is set
      if (!accumulated) {
        setMessages(prev => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          if (last && last.role === 'assistant' && !last.content) {
            updated[updated.length - 1] = { ...last, content: '응답을 받지 못했습니다.' };
          }
          return updated;
        });
      }

    } catch (err: any) {
      if (err.name === 'AbortError') {
        // User cancelled - keep partial content
        setMessages(prev => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          if (last?.role === 'assistant' && last.content) {
            updated[updated.length - 1] = { ...last, content: last.content + '\n\n[생성 중단됨]' };
          } else if (last?.role === 'assistant' && !last.content) {
            updated.pop();
          }
          return updated;
        });
      } else {
        const errorMsg = err.message || 'PFM LLM 서버에 연결할 수 없습니다';
        setError(errorMsg);
        if (errorMsg.includes('Failed to fetch') || errorMsg.includes('NetworkError')) {
          setServerStatus('offline');
        }
        // Remove empty assistant message on error
        setMessages(prev => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          if (last?.role === 'assistant' && !last.content) updated.pop();
          return updated;
        });
      }
    } finally {
      setIsLoading(false);
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="container py-8 px-4 md:px-0 max-w-6xl">
      <header className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full mb-4">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium text-primary">AI-Powered</span>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-primary">
          PFM Simulation Assistant
        </h1>
        <p className="text-muted-foreground mt-2 text-lg">
          AI 기반 Phase-Field 시뮬레이션 파라미터 생성 및 상담
        </p>
      </header>

      <div className="grid lg:grid-cols-4 gap-6">
        {/* Sidebar with example prompts */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <Cpu className="h-4 w-4" />
                예시 질문
              </CardTitle>
              <CardDescription className="text-xs">
                클릭하여 시작하세요
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {examplePrompts.map((prompt, index) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  className="w-full text-left h-auto py-2 px-3 text-xs whitespace-normal justify-start"
                  onClick={() => sendMessage(prompt)}
                  disabled={isLoading}
                >
                  {prompt}
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-sm">서버 상태</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <div className={`h-2 w-2 rounded-full ${
                  serverStatus === 'online' ? 'bg-green-500 animate-pulse' :
                  serverStatus === 'offline' ? 'bg-red-500' :
                  'bg-yellow-500 animate-pulse'
                }`} />
                <span className="text-xs text-muted-foreground">
                  {serverStatus === 'online' ? 'pfm.cmsl-kookmin.com' :
                   serverStatus === 'offline' ? '서버 연결 불가' :
                   '확인 중...'}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main chat area */}
        <div className="lg:col-span-3">
          <Card className="h-[600px] flex flex-col">
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-primary" />
                PFM Expert Chat
              </CardTitle>
            </CardHeader>

            <CardContent className="flex-1 flex flex-col p-0">
              {/* Messages area */}
              <ScrollArea className="flex-1 p-4" ref={scrollAreaRef}>
                {messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center text-muted-foreground">
                    <div>
                      <Bot className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p className="text-lg font-medium">PFM Simulation Assistant</p>
                      <p className="text-sm mt-2">
                        Phase-field 시뮬레이션에 관한 질문이나<br />
                        입력 파라미터 생성을 요청해보세요.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {messages.map((message, index) => (
                      <div
                        key={index}
                        className={`flex gap-3 ${
                          message.role === 'user' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {message.role === 'assistant' && (
                          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                            <Bot className="h-4 w-4 text-primary" />
                          </div>
                        )}
                        <div
                          className={`max-w-[80%] rounded-lg px-4 py-3 ${
                            message.role === 'user'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted'
                          }`}
                        >
                          <pre className="whitespace-pre-wrap font-sans text-sm">
                            {message.content}
                            {isStreaming && index === messages.length - 1 && message.role === 'assistant' && (
                              <span className="inline-block w-1.5 h-4 bg-primary/60 animate-pulse ml-0.5 align-text-bottom" />
                            )}
                          </pre>
                          <span className="text-[10px] opacity-60 mt-1 block">
                            {message.timestamp.toLocaleTimeString()}
                          </span>
                        </div>
                        {message.role === 'user' && (
                          <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                            <User className="h-4 w-4 text-primary-foreground" />
                          </div>
                        )}
                      </div>
                    ))}
                    {isLoading && !isStreaming && (
                      <div className="flex gap-3 justify-start">
                        <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                          <Bot className="h-4 w-4 text-primary" />
                        </div>
                        <div className="bg-muted rounded-lg px-4 py-3">
                          <Loader2 className="h-4 w-4 animate-spin" />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </ScrollArea>

              {/* Error display */}
              {error && (
                <div className="px-4 pb-2">
                  <Alert variant="destructive">
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                </div>
              )}

              {/* Input area */}
              <div className="border-t p-4">
                <div className="flex gap-2">
                  <Textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="PFM 시뮬레이션에 관해 질문하세요..."
                    className="min-h-[60px] resize-none"
                    disabled={isLoading}
                  />
                  {isStreaming ? (
                    <Button
                      onClick={stopGeneration}
                      variant="destructive"
                      size="icon"
                      className="h-[60px] w-[60px]"
                    >
                      <StopCircle className="h-5 w-5" />
                    </Button>
                  ) : (
                    <Button
                      onClick={() => sendMessage()}
                      disabled={isLoading || !input.trim()}
                      size="icon"
                      className="h-[60px] w-[60px]"
                    >
                      {isLoading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Send className="h-5 w-5" />
                      )}
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-2 text-center">
                  Powered by Llama 3.1 70B • CMSL Lab Server
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
