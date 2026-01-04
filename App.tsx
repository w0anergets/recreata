import React, { useState, useEffect, useRef } from 'react';
import { TelegramConfig, PostState, IncomingMessage, MediaAttachment, IncomingMedia, BrandPersona, AutoPostConfig, AutoPostLog, UserProfile, PlanType } from './types';
import { generatePostText, generatePostImage, rewriteContent, analyzeBrandAssets, createImagePromptFromText, shortenContent, generateTopicFromKB } from './services/ai';
import { sendToTelegram, testConnection, getRecentChats, getIncomingMessages, downloadTelegramFile, resetWebhook, getChatInfo } from './services/telegram';
import { processBrandFile } from './services/fileUtils';
import LandingPage from './components/LandingPage';
import UserProfileComponent from './components/UserProfile';

// Helper: Resize image
const resizeImage = (urlOrBase64: string, maxWidth = 512, maxHeight = 512): Promise<string> => {
  return new Promise((resolve) => {
    if (urlOrBase64.startsWith('data:video')) {
        resolve(urlOrBase64);
        return;
    }
    const img = new Image();
    img.crossOrigin = "Anonymous"; 
    img.src = urlOrBase64;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      if (width > height) {
        if (width > maxWidth) {
          height *= maxWidth / width;
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width *= maxHeight / height;
          height = maxHeight;
        }
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      } else {
        resolve(urlOrBase64);
      }
    };
    img.onerror = () => {
        resolve(urlOrBase64);
    };
  });
};

const getRandomSubset = (arr: string[], count: number): string[] => {
    if (!arr || arr.length <= count) return arr || [];
    const shuffled = [...arr].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
};

const App: React.FC = () => {
  // State for Landing Page vs App
  const [isInApp, setIsInApp] = useState(false);

  // USER & CONFIG STATE
  const [config, setConfig] = useState<TelegramConfig>({ botToken: '', chatId: '' });
  const [showProfile, setShowProfile] = useState(false); // Replaces showConfig
  
  // Initialize Fake User Data (or load from storage)
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
      const saved = localStorage.getItem('recreata_user');
      if (saved) return JSON.parse(saved);
      return {
          id: `U-${Math.floor(Math.random() * 1000000)}`,
          email: `user${Math.floor(Math.random()*1000)}@gmail.com`,
          phone: `+7 (999) ${Math.floor(Math.random()*900)+100}-${Math.floor(Math.random()*90)+10}-${Math.floor(Math.random()*90)+10}`,
          subscription: {
              plan: 'demo',
              postsUsed: 0,
              postsLimit: 15,
              expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
          }
      };
  });

  // Save user profile changes
  useEffect(() => {
      localStorage.setItem('recreata_user', JSON.stringify(userProfile));
  }, [userProfile]);

  const handleUpdateSubscription = (newPlan: PlanType) => {
      let limit = 15;
      if (newPlan === 'start') limit = 30;
      if (newPlan === 'smart') limit = 150;
      if (newPlan === 'star') limit = 1000;
      
      setUserProfile(prev => ({
          ...prev,
          subscription: {
              ...prev.subscription,
              plan: newPlan,
              postsLimit: limit,
              // Optional: reset usage or keep it? Keeping it makes sense for upgrades.
              // postsUsed: 0 
          }
      }));
  };

  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'failed'>('idle');
  const [chatInfo, setChatInfo] = useState<{title: string, photoUrl?: string} | null>(null);
  
  // UI State
  const [activeTab, setActiveTab] = useState<'editor' | 'rewriter' | 'brander' | 'autopost'>('editor');
  const [showMobilePreview, setShowMobilePreview] = useState(false); // Mobile toggle

  // Scanner
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [foundChats, setFoundChats] = useState<Array<{id: string, title: string, type: string}>>([]);
  
  // Feed
  const [incomingMsgs, setIncomingMsgs] = useState<IncomingMessage[]>([]);
  const [isRefreshingFeed, setIsRefreshingFeed] = useState(false);
  const [manualSourceText, setManualSourceText] = useState('');
  
  // Preview / Popup
  const [previewMsg, setPreviewMsg] = useState<IncomingMessage | null>(null); 
  const [previewThumbnails, setPreviewThumbnails] = useState<Record<string, string>>({});
  const [popupBrandId, setPopupBrandId] = useState<string>('default');

  // Brands
  const [brands, setBrands] = useState<BrandPersona[]>([]);
  const [activeBrandId, setActiveBrandId] = useState<string>('default');
  const [isBrandMode, setIsBrandMode] = useState<'list' | 'form'>('list');
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  
  // Brand Form vars... (kept same)
  const [brandFormName, setBrandFormName] = useState('');
  const [brandFormDesc, setBrandFormDesc] = useState('');
  const [brandFormPrompt, setBrandFormPrompt] = useState('');
  const [brandFormAvatar, setBrandFormAvatar] = useState('');
  const [brandFormAvatarPrompt, setBrandFormAvatarPrompt] = useState('');
  const [brandFormKB, setBrandFormKB] = useState<{name: string, content: string}[]>([]); 
  const [brandFormWebSearch, setBrandFormWebSearch] = useState(false); 
  const [brandFormCreativity, setBrandFormCreativity] = useState(0); 
  const [brandStyleImages, setBrandStyleImages] = useState<string[]>([]);
  const [brandCharacterImages, setBrandCharacterImages] = useState<string[]>([]); 
  const [brandLogoImages, setBrandLogoImages] = useState<string[]>([]);
  const [analysisFiles, setAnalysisFiles] = useState<{name: string, content: string, type: 'text' | 'image'}[]>([]);
  const [brandProcessing, setBrandProcessing] = useState({ isProcessing: false, progress: 0, step: '' });

  // Refs
  const analysisInputRef = useRef<HTMLInputElement>(null);
  const kbInputRef = useRef<HTMLInputElement>(null);
  const styleInputRef = useRef<HTMLInputElement>(null);
  const charInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto Post
  const [autoConfig, setAutoConfig] = useState<AutoPostConfig>({
      isActive: false,
      brandId: 'default',
      isImmediateActive: true,
      isScheduledActive: false,
      mediaAction: 'redraw',
      videoAction: 'keep',
      includeSources: true,
      scheduleIntervalMinutes: 60
  });
  const [autoLogs, setAutoLogs] = useState<AutoPostLog[]>([]);
  const [usedTopics, setUsedTopics] = useState<string[]>([]);
  const autoIntervalRef = useRef<number | null>(null);
  const processedMsgIdsRef = useRef<Set<string>>(new Set());
  const lastScheduleRunRef = useRef<number>(0);
  const isBusyRef = useRef<boolean>(false);

  const addLog = (message: string, type: AutoPostLog['type'] = 'info') => {
      setAutoLogs(prev => [{
          id: Math.random().toString(36),
          timestamp: Date.now(),
          type,
          message
      }, ...prev.slice(0, 49)]);
  };

  // Editor State
  const [post, setPost] = useState<PostState>({
    text: '',
    attachments: [],
    isLoading: false,
    loadingProgress: 0,
    loadingStep: '',
    status: 'idle'
  });

  const [imgGenConfig, setImgGenConfig] = useState<{show: boolean, prompt: string, ratio: string, loadingPrompt: boolean}>({
      show: false, 
      prompt: '', 
      ratio: '1:1',
      loadingPrompt: false
  });

  const [aiPrompt, setAiPrompt] = useState('');
  const [imagePrompt, setImagePrompt] = useState('');

  // Initialization
  useEffect(() => {
    const savedToken = localStorage.getItem('tg_bot_token');
    const savedChatId = localStorage.getItem('tg_chat_id');
    if (savedToken && savedChatId) {
      setConfig({ botToken: savedToken, chatId: savedChatId });
    } else {
      // Don't show config immediately if on landing page
      if (isInApp) setShowProfile(true);
    }
    const savedBrands = localStorage.getItem('tg_brands');
    if (savedBrands) {
        try {
            setBrands(JSON.parse(savedBrands));
        } catch (e) { console.error("Failed to load brands", e); }
    }
  }, [isInApp]);

  useEffect(() => {
      try {
        if (brands.length > 0) {
            localStorage.setItem('tg_brands', JSON.stringify(brands));
        } else {
            localStorage.setItem('tg_brands', JSON.stringify([]));
        }
      } catch (e: any) {
          console.error("Storage Save Error:", e);
      }
  }, [brands]);

  useEffect(() => {
      if (previewMsg) {
          setPopupBrandId(activeBrandId);
      }
  }, [previewMsg, activeBrandId]);

  useEffect(() => {
      if (!post.text.trim()) {
          setImagePrompt('');
      }
  }, [post.text]);

  useEffect(() => {
    if (!config.botToken || !isInApp) return;
    handleRefreshFeed();
    if (config.chatId) {
        getChatInfo(config.botToken, config.chatId).then(info => {
            if (info) setChatInfo(info);
        });
    }
    const interval = setInterval(() => {
        handleRefreshFeed(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [config.botToken, config.chatId, isInApp]);

  // --- AUTOMATION LOOP ---
  useEffect(() => {
      if (autoConfig.isActive && config.botToken && config.chatId && isInApp) {
          if (!autoIntervalRef.current) {
               addLog("Автопостинг запущен. Мониторинг...", "info");
               getIncomingMessages(config.botToken).then(msgs => {
                  msgs.forEach(m => processedMsgIdsRef.current.add(m.id));
               });
          }

          const executeWithRetry = async (fn: () => Promise<void>, maxRetries = 3) => {
               for (let i = 0; i < maxRetries; i++) {
                   try {
                       await fn();
                       return; 
                   } catch (e: any) {
                       if (e.message.includes("QUOTA")) throw e; 
                       if (i === maxRetries - 1) throw e;
                       addLog(`Ошибка (Попытка ${i+1}/${maxRetries}): ${e.message}. Повтор...`, "error");
                       await new Promise(r => setTimeout(r, 3000));
                   }
               }
          };

          const loop = async () => {
              if (isBusyRef.current) return;
              try {
                  const persona = brands.find(b => b.id === autoConfig.brandId);
                  
                  // Check Usage Limit
                  if (userProfile.subscription.postsUsed >= userProfile.subscription.postsLimit) {
                       addLog("Лимит постов исчерпан. Обновите тариф.", "error");
                       setAutoConfig(prev => ({...prev, isActive: false}));
                       return;
                  }

                  // IMMEDIATE
                  if (autoConfig.isImmediateActive) {
                      const msgs = await getIncomingMessages(config.botToken);
                      const newMsgs = msgs.filter(m => !processedMsgIdsRef.current.has(m.id));
                      
                      if (newMsgs.length > 0) {
                          isBusyRef.current = true;
                          const msg = newMsgs[newMsgs.length - 1]; 
                          processedMsgIdsRef.current.add(msg.id);
                          addLog(`Новое сообщение: ${msg.id}`, "action");

                          await executeWithRetry(async () => {
                                let newText = '';
                                if (msg.text) {
                                    newText = await rewriteContent(msg.text, persona, msg.media.length > 0);
                                    addLog("Текст переписан.", "success");
                                }

                                const newAttachments: MediaAttachment[] = [];
                                const action = autoConfig.mediaAction;

                                if (action === 'create_new') {
                                    addLog("Генерация обложки...", "action");
                                    const prompt = await createImagePromptFromText(newText || msg.text || "abstract");
                                    const newImg = await generatePostImage(prompt, '1:1', persona?.styleImages, persona?.characterImages, persona?.logoImages);
                                    newAttachments.push({ id: Math.random().toString(), type: 'photo', data: newImg, mimeType: 'image/png' });
                                } 
                                else {
                                    for (const item of msg.media) {
                                        if (item.type === 'video') {
                                            if (autoConfig.videoAction === 'keep') {
                                                newAttachments.push({ id: Math.random().toString(), type: 'video', data: '', telegramFileId: item.fileId });
                                            }
                                            continue; 
                                        }
                                        if (action === 'keep') {
                                            newAttachments.push({ id: Math.random().toString(), type: 'photo', data: '', telegramFileId: item.fileId });
                                        } 
                                        else if (action === 'redraw') {
                                            addLog("Перерисовка...", "action");
                                            const fileData = await downloadTelegramFile(config.botToken, item.fileId, 'image/jpeg');
                                            if (fileData) {
                                                const resized = await resizeImage(fileData.data, 512, 512);
                                                const redrawn = await generatePostImage("Redraw this", "1:1", persona?.styleImages, persona?.characterImages, persona?.logoImages, resized);
                                                newAttachments.push({ id: Math.random().toString(), type: 'photo', data: redrawn, mimeType: 'image/png' });
                                            }
                                        }
                                    }
                                }
                                const limit = newAttachments.length > 0 ? 1024 : 4096;
                                if (newText.length > limit) newText = await shortenContent(newText, limit - 100, persona);
                                
                                if (!autoConfig.includeSources) {
                                    newText = newText.replace(/🔍\s*Источники:.*$/gim, '').trim();
                                }

                                const res = await sendToTelegram(config.botToken, config.chatId, newText, newAttachments);
                                if (res.ok) {
                                    addLog("Пост опубликован!", "success");
                                    // Update Usage
                                    setUserProfile(prev => ({ ...prev, subscription: { ...prev.subscription, postsUsed: prev.subscription.postsUsed + 1 } }));
                                    setPost({ text: newText, attachments: newAttachments, isLoading: false, loadingProgress: 0, loadingStep: '', status: 'success' });
                                } else throw new Error(res.error || "Ошибка отправки");
                          }).catch(err => {
                              addLog(`Ошибка: ${err.message}`, "error");
                          }).finally(() => {
                              isBusyRef.current = false;
                          });
                          return;
                      }
                  }

                  // SCHEDULED
                  if (autoConfig.isScheduledActive) {
                      const now = Date.now();
                      const intervalMs = autoConfig.scheduleIntervalMinutes * 60 * 1000;

                      if (now - lastScheduleRunRef.current > intervalMs) {
                          isBusyRef.current = true;
                          lastScheduleRunRef.current = now;
                          addLog("Запуск планировщика...", "action");

                          await executeWithRetry(async () => {
                              let kbTopic = "";
                              let prompt = "Write an interesting fact or tip.";

                              if (persona && persona.knowledgeBase && persona.knowledgeBase.length > 0) {
                                  const shuffledKB = [...persona.knowledgeBase].sort(() => 0.5 - Math.random());
                                  const selectedDocs = shuffledKB.slice(0, 3);
                                  const combined = selectedDocs.map(d => `--- ${d.name} ---\n${d.content}`).join('\n');
                                  kbTopic = await generateTopicFromKB(combined, usedTopics);
                                  setUsedTopics(prev => [kbTopic, ...prev].slice(0, 50));
                                  prompt = `Topic: "${kbTopic}"`;
                                  addLog(`Тема: ${kbTopic.substring(0, 30)}...`, "info");
                              }

                              let newText = await generatePostText(prompt, "", persona, false);
                              addLog("Текст готов.", "success");
                              const imgPrompt = await createImagePromptFromText(newText);
                              const newImg = await generatePostImage(imgPrompt, "1:1", persona?.styleImages, persona?.characterImages, persona?.logoImages);
                              addLog("Картинка готова.", "success");

                              const attachments: MediaAttachment[] = [{ id: Math.random().toString(), type: 'photo', data: newImg, mimeType: 'image/png' }];
                              if (newText.length > 1024) newText = await shortenContent(newText, 900, persona);

                              if (!autoConfig.includeSources) {
                                  newText = newText.replace(/🔍\s*Источники:.*$/gim, '').trim();
                              }

                              const res = await sendToTelegram(config.botToken, config.chatId, newText, attachments);
                              if (res.ok) {
                                  addLog("Опубликовано!", "success");
                                  // Update Usage
                                  setUserProfile(prev => ({ ...prev, subscription: { ...prev.subscription, postsUsed: prev.subscription.postsUsed + 1 } }));
                                  setPost({ text: newText, attachments: attachments, isLoading: false, loadingProgress: 0, loadingStep: '', status: 'success' });
                              } else throw new Error(res.error);
                          }).catch(err => {
                              addLog(`Ошибка: ${err.message}`, "error");
                          }).finally(() => {
                              isBusyRef.current = false;
                          });
                      }
                  }

              } catch (e: any) {
                  addLog(`Loop Error: ${e.message}`, "error");
                  isBusyRef.current = false;
              }
          };

          const timer = setInterval(loop, 5000);
          autoIntervalRef.current = timer as any;

      } else {
          if (autoIntervalRef.current) {
              clearInterval(autoIntervalRef.current);
              autoIntervalRef.current = null;
          }
      }

      return () => {
          if (autoIntervalRef.current) clearInterval(autoIntervalRef.current);
      };
  }, [
      autoConfig.isActive, autoConfig.isImmediateActive, autoConfig.isScheduledActive, 
      autoConfig.scheduleIntervalMinutes, autoConfig.mediaAction, autoConfig.videoAction, autoConfig.includeSources,
      config.botToken, config.chatId, autoConfig.brandId, usedTopics, brands, isInApp, userProfile.subscription
  ]);

  const saveConfig = () => { localStorage.setItem('tg_bot_token', config.botToken); localStorage.setItem('tg_chat_id', config.chatId); };
  useEffect(() => { saveConfig(); }, [config]); // Auto-save config when it changes inside UserProfile

  const handleTestConnection = async () => { setTestStatus('testing'); const isOk = await testConnection(config.botToken); setTestStatus(isOk ? 'success' : 'failed'); setTimeout(() => setTestStatus('idle'), 3000); };
  const handleScanChats = async () => { if (!config.botToken) return; setIsScanning(true); setScanMessage(''); setFoundChats([]); const chats = await getRecentChats(config.botToken); setFoundChats(chats); if (chats.length === 0) setScanMessage('Авто-поиск не дал результатов.'); setIsScanning(false); };
  const handleRefreshFeed = async (silent = false) => { if (!config.botToken) return; if (!silent) setIsRefreshingFeed(true); const msgs = await getIncomingMessages(config.botToken); if (msgs.length > 0) setIncomingMsgs(msgs); if (!silent) setIsRefreshingFeed(false); };
  // ... [Other Handlers similar to before]
  const openBrandForm = (brand?: BrandPersona) => { if (brand) { setEditingBrandId(brand.id); setBrandFormName(brand.name); setBrandFormDesc(brand.description); setBrandFormPrompt(brand.systemPrompt); setBrandFormAvatar(brand.avatarUrl); setBrandFormAvatarPrompt(''); setBrandStyleImages(brand.styleImages || []); setBrandCharacterImages(brand.characterImages || []); setBrandLogoImages(brand.logoImages || []); setBrandFormKB(brand.knowledgeBase || []); setBrandFormWebSearch(brand.useWebSearch || false); setBrandFormCreativity(brand.creativityLevel || 0); setAnalysisFiles([]); } else { setEditingBrandId(null); setBrandFormName(''); setBrandFormDesc(''); setBrandFormPrompt(''); setBrandFormAvatar(''); setBrandFormAvatarPrompt(''); setBrandStyleImages([]); setBrandCharacterImages([]); setBrandLogoImages([]); setBrandFormKB([]); setBrandFormWebSearch(false); setBrandFormCreativity(0); setAnalysisFiles([]); } setIsBrandMode('form'); };
  const handleAnalysisFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => { if (!e.target.files) return; const filesToProcess = Array.from(e.target.files); setBrandProcessing({ isProcessing: true, progress: 5, step: `Processing...` }); try { for (let i = 0; i < filesToProcess.length; i++) { const file = filesToProcess[i]; try { const processed = await processBrandFile(file); setAnalysisFiles(prev => [...prev, { name: processed.name, content: processed.content, type: processed.type }]); } catch (err: any) { alert(`Error: ${err.message}`); } } } finally { setBrandProcessing({ isProcessing: false, progress: 0, step: '' }); if (analysisInputRef.current) analysisInputRef.current.value = ''; } };
  const handleBrandKBUpload = async (e: React.ChangeEvent<HTMLInputElement>) => { if (!e.target.files) return; const files = Array.from(e.target.files); setBrandProcessing({ isProcessing: true, progress: 10, step: 'Updating KB...' }); for (const file of files) { try { const processed = await processBrandFile(file); if (processed.type === 'text') setBrandFormKB(prev => [...prev, { name: processed.name, content: processed.content }]); } catch (err) { console.error(err); } } setBrandProcessing({ isProcessing: false, progress: 0, step: '' }); if (kbInputRef.current) kbInputRef.current.value = ''; };
  const handleAnyImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'style' | 'character' | 'logo') => { if (!e.target.files) return; const files = Array.from(e.target.files); for (const file of files) { if (!file.type.startsWith('image/')) continue; try { const processed = await processBrandFile(file); const resized = await resizeImage(processed.content, 512, 512); if (type === 'style') setBrandStyleImages(prev => [...prev, resized]); if (type === 'character') setBrandCharacterImages(prev => [...prev, resized]); if (type === 'logo') setBrandLogoImages(prev => [...prev, resized]); } catch (err) { console.error(err); } } if (type === 'style' && styleInputRef.current) styleInputRef.current.value = ''; if (type === 'character' && charInputRef.current) charInputRef.current.value = ''; if (type === 'logo' && logoInputRef.current) logoInputRef.current.value = ''; };
  const removeAnyImage = (index: number, type: 'style' | 'character' | 'logo') => { if (type === 'style') setBrandStyleImages(prev => prev.filter((_, i) => i !== index)); if (type === 'character') setBrandCharacterImages(prev => prev.filter((_, i) => i !== index)); if (type === 'logo') setBrandLogoImages(prev => prev.filter((_, i) => i !== index)); };
  const runBrandAnalysis = async () => { if (analysisFiles.length === 0) return; setBrandProcessing({ isProcessing: true, progress: 10, step: 'Analyzing...' }); try { const texts = analysisFiles.filter(f => f.type === 'text').map(f => f.content); const images = analysisFiles.filter(f => f.type === 'image').map(f => f.content); const analysis = await analyzeBrandAssets(texts, images); setBrandFormName(analysis.name); setBrandFormPrompt(analysis.systemPrompt); setBrandFormAvatarPrompt(analysis.avatarPrompt); setBrandFormDesc(`AI-Editor based on ${analysisFiles.length} files.`); try { const avatarUrl = await generatePostImage(analysis.avatarPrompt, '1:1', brandStyleImages); const resized = await resizeImage(avatarUrl, 256, 256); setBrandFormAvatar(resized); } catch (e) {} } catch (e: any) { alert(e.message); } setBrandProcessing({ isProcessing: false, progress: 0, step: '' }); };
  const regenerateBrandAvatar = async () => { setBrandProcessing({ isProcessing: true, progress: 10, step: 'Generating Avatar...' }); try { const prompt = brandFormAvatarPrompt || `Professional avatar for ${brandFormName}`; const url = await generatePostImage(prompt, '1:1', brandStyleImages); const resized = await resizeImage(url, 256, 256); setBrandFormAvatar(resized); } catch (e: any) { alert(e.message); } setBrandProcessing({ isProcessing: false, progress: 0, step: '' }); };
  const saveBrandPersona = () => { if (!brandFormName) return; const newPersona: BrandPersona = { id: editingBrandId || Math.random().toString(36).substr(2,9), name: brandFormName, systemPrompt: brandFormPrompt, knowledgeBase: brandFormKB, useWebSearch: brandFormWebSearch, creativityLevel: brandFormCreativity, styleImages: brandStyleImages, characterImages: brandCharacterImages, logoImages: brandLogoImages, avatarUrl: brandFormAvatar || `https://ui-avatars.com/api/?name=${brandFormName}`, description: brandFormDesc, createdAt: Date.now() }; if (editingBrandId) setBrands(prev => prev.map(b => b.id === editingBrandId ? newPersona : b)); else setBrands(prev => [...prev, newPersona]); setIsBrandMode('list'); setAnalysisFiles([]); };
  const handleDeleteBrand = (e: React.MouseEvent, id: string) => { e.stopPropagation(); if(confirm("Delete?")) setBrands(prev => prev.filter(b => b.id !== id)); };
  const getActivePersona = (overrideId?: string) => { const idToCheck = overrideId || activeBrandId; return idToCheck === 'default' ? undefined : brands.find(b => b.id === idToCheck); };
  const openImageGenModal = async () => { let initPrompt = imagePrompt; setImgGenConfig({ show: true, prompt: initPrompt, ratio: '1:1', loadingPrompt: !initPrompt }); if (!initPrompt && post.text) { try { const generated = await createImagePromptFromText(post.text); setImgGenConfig(prev => ({ ...prev, prompt: generated, loadingPrompt: false })); } catch (e) { setImgGenConfig(prev => ({ ...prev, prompt: "Abstract creative cover", loadingPrompt: false })); } } else { setImgGenConfig(prev => ({ ...prev, loadingPrompt: false })); } };
  const confirmGenerateImage = async () => { setImgGenConfig(prev => ({ ...prev, show: false })); if (!imgGenConfig.prompt) return; setPost(prev => ({ ...prev, isLoading: true, status: 'generating_image', loadingProgress: 10, loadingStep: 'Generating Image...' })); try { const persona = getActivePersona(); const img = await generatePostImage(imgGenConfig.prompt, imgGenConfig.ratio, persona?.styleImages, persona?.characterImages, persona?.logoImages); setPost(prev => ({ ...prev, attachments: [...prev.attachments, { id: Math.random().toString(), type: 'photo', data: img, mimeType: 'image/png' }], isLoading: false, status: 'success' })); } catch (e: any) { setPost(prev => ({ ...prev, isLoading: false, status: 'error', statusMessage: e.message })); } };
  const handleRedrawAttachment = async (id: string) => { const target = post.attachments.find(a => a.id === id); if (!target) return; setPost(prev => ({ ...prev, isLoading: true, status: 'generating_image', loadingStep: 'Redrawing...' })); try { const persona = getActivePersona(); const ref = await resizeImage(target.data, 512, 512); const prompt = post.text ? "Redesign this image to match the post." : "Redesign this in brand style."; const img = await generatePostImage(prompt, '1:1', persona?.styleImages, persona?.characterImages, persona?.logoImages, ref); setPost(prev => ({ ...prev, attachments: [...prev.attachments, { id: Math.random().toString(), type: 'photo', data: img, mimeType: 'image/png' }], isLoading: false, status: 'success' })); } catch (e: any) { setPost(prev => ({ ...prev, isLoading: false, status: 'error', statusMessage: e.message })); } };
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => { if (!e.target.files) return; const file = e.target.files[0]; const url = URL.createObjectURL(file); const type = file.type.startsWith('video') ? 'video' : 'photo'; setPost(prev => ({ ...prev, attachments: [...prev.attachments, { id: Math.random().toString(), type, data: url, mimeType: file.type, file }] })); if (fileInputRef.current) fileInputRef.current.value = ''; };
  const removeAttachment = (id: string) => setPost(prev => ({ ...prev, attachments: prev.attachments.filter(a => a.id !== id) }));
  
  const handleSendPost = async () => { 
      if (!config.botToken) { setShowProfile(true); return; } 
      
      // Check limits
      if (userProfile.subscription.postsUsed >= userProfile.subscription.postsLimit) {
          alert('Лимит постов исчерпан! Пожалуйста, обновите тариф в настройках.');
          setShowProfile(true);
          return;
      }

      setPost(prev => ({ ...prev, isLoading: true, status: 'sending', loadingStep: 'Sending...' })); 
      const res = await sendToTelegram(config.botToken, config.chatId, post.text, post.attachments); 
      if (res.ok) {
          // Increment usage
          setUserProfile(prev => ({
              ...prev,
              subscription: {
                  ...prev.subscription,
                  postsUsed: prev.subscription.postsUsed + 1
              }
          }));
          setPost(prev => ({ ...prev, isLoading: false, status: 'success', statusMessage: 'Published!' })); 
      } else {
          setPost(prev => ({ ...prev, isLoading: false, status: 'error', statusMessage: res.error })); 
      }
  };
  
  const clearPost = () => { if(confirm('Clear?')) setPost({ text: '', attachments: [], isLoading: false, status: 'idle', loadingProgress: 0, loadingStep: '' }); };
  const handleGenerateText = async () => { if (!aiPrompt) return; setPost(prev => ({ ...prev, isLoading: true, status: 'generating_text', loadingStep: 'Writing...' })); try { const txt = await generatePostText(aiPrompt, post.text, getActivePersona(), post.attachments.length > 0); setPost(prev => ({ ...prev, text: txt, isLoading: false, status: 'success' })); } catch (e: any) { setPost(prev => ({ ...prev, isLoading: false, status: 'error', statusMessage: e.message })); } };
  const handleShorten = async () => { setPost(prev => ({ ...prev, isLoading: true, status: 'generating_text', loadingStep: 'Shortening...' })); try { const txt = await shortenContent(post.text, 1000, getActivePersona()); setPost(prev => ({ ...prev, text: txt, isLoading: false, status: 'success' })); } catch (e: any) { setPost(prev => ({ ...prev, isLoading: false, status: 'error', statusMessage: e.message })); } };
  const handleRewrite = async (msg: IncomingMessage, brandId: string) => { setPreviewMsg(null); setActiveTab('editor'); const persona = brands.find(b => b.id === brandId); setPost({ text: '', attachments: [], isLoading: true, status: 'generating_text', loadingProgress: 5, loadingStep: 'Rewriting...' }); try { const txt = await rewriteContent(msg.text, persona, msg.media.length > 0); const atts: MediaAttachment[] = []; for (const m of msg.media) { const f = await downloadTelegramFile(config.botToken, m.fileId, m.mimeType); if (f) atts.push({ id: Math.random().toString(), type: m.type, data: f.data, telegramFileId: m.fileId, mimeType: m.mimeType }); } setPost({ text: txt, attachments: atts, isLoading: false, loadingProgress: 0, loadingStep: '', status: 'success' }); } catch (e: any) { setPost(prev => ({ ...prev, isLoading: false, status: 'error', statusMessage: e.message })); } };

  // --- RENDERERS ---
  // ... [Overlay, Visualizer, Grid, Editor, Rewriter, AutoPost, BranderList, BranderForm] 
  const renderOverlay = () => { /* same */ 
      if (post.isLoading || brandProcessing.isProcessing) {
          const step = post.isLoading ? post.loadingStep : brandProcessing.step;
          return <div className="fixed inset-0 z-[100] bg-black/80 flex flex-col items-center justify-center backdrop-blur-sm animate-fade-in"><div className="text-white text-xl font-bold mb-4">{step}</div><div className="w-12 h-12 border-4 border-accent-purple border-t-transparent rounded-full animate-spin"></div></div>;
      }
      if (post.status === 'success' || post.status === 'error') {
          return <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center backdrop-blur-sm animate-fade-in" onClick={() => setPost(prev => ({...prev, status: 'idle'}))}><div className="bg-[#121212] p-8 rounded-3xl border border-white/10 text-center animate-scale-in" onClick={e=>e.stopPropagation()}><h3 className={`text-2xl font-bold mb-2 ${post.status === 'success' ? 'text-green-500' : 'text-red-500'}`}>{post.status === 'success' ? 'Успешно!' : 'Ошибка'}</h3><p className="text-zinc-400 mb-6">{post.statusMessage}</p><button onClick={() => setPost(prev => ({...prev, status: 'idle'}))} className="bg-white text-black px-6 py-2 rounded-xl font-bold hover:bg-zinc-200 transition-colors">OK</button></div></div>;
      }
      return null;
  };
  const renderVisualizer = () => ( /* same */ <div className="w-full h-full relative overflow-hidden flex items-center justify-center bg-[#050505]"><div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,#000_70%,transparent_100%)]"></div><div className="relative z-10 w-full md:w-[380px] h-full md:h-[750px] bg-black md:rounded-[50px] md:border-[8px] md:border-zinc-800 shadow-2xl overflow-hidden flex flex-col md:ring-1 ring-white/10"><div className="hidden md:block absolute top-0 left-1/2 -translate-x-1/2 h-7 w-32 bg-black rounded-b-2xl z-20"></div><div className="h-12 bg-bg-panel w-full flex items-end px-6 pb-2 justify-between text-xs font-medium text-white z-10"><span>9:41</span><div className="flex gap-1.5"><i className="fa-solid fa-signal"></i><i className="fa-solid fa-wifi"></i><i className="fa-solid fa-battery-full"></i></div></div><div className="bg-bg-panel px-4 py-2 flex items-center gap-3 border-b border-white/5 z-10"><div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-500 to-purple-500 flex items-center justify-center text-white font-bold text-xs shadow-lg">{chatInfo?.photoUrl ? <img src={chatInfo.photoUrl} className="w-full h-full rounded-full object-cover" /> : 'TG'}</div><div><h4 className="text-white text-sm font-semibold leading-none">{chatInfo?.title || 'Мой Канал'}</h4><p className="text-zinc-500 text-[10px] mt-1">подписчики</p></div></div><div className="flex-1 bg-black overflow-y-auto p-3 relative space-y-4"><div className="absolute inset-0 opacity-20 bg-[url('https://camo.githubusercontent.com/4953c896d07d6a591e0a96934c5625c28054c251d18776664d4220b33c1f201e/68747470733a2f2f7765622e74656c656772616d2e6f72672f696d672f62675f706177732e706e67')] bg-repeat"></div><div className="relative z-10 bg-[#212121] rounded-tl-2xl rounded-tr-2xl rounded-br-2xl rounded-bl-md max-w-[95%] ml-auto p-1 shadow-lg border border-white/5 animate-fade-in">{post.attachments.length > 0 && (<div className="mb-1 overflow-hidden rounded-lg">{post.attachments.length === 1 ? (<div className="relative w-full bg-black">{post.attachments[0].type === 'video' ? <video src={post.attachments[0].data} className="w-full h-auto max-h-[400px] object-contain" controls playsInline /> : <img src={post.attachments[0].data} className="w-full h-auto max-h-[400px] object-contain" />}</div>) : (<div className="grid grid-cols-2 gap-0.5">{post.attachments.slice(0, 4).map((att, i) => (<div key={i} className="aspect-square bg-zinc-800 relative overflow-hidden">{att.type === 'video' ? <video src={att.data} className="w-full h-full object-cover" /> : <img src={att.data} className="w-full h-full object-cover" />}</div>))}</div>)}</div>)}{post.text && <div className="px-3 py-2 text-[13px] text-zinc-200 whitespace-pre-wrap leading-relaxed" dangerouslySetInnerHTML={{ __html: post.text.replace(/\n/g, '<br/>') }} />}<div className="flex justify-end px-2 pb-1 gap-1"><span className="text-[10px] text-zinc-500">{new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span><i className="fa-solid fa-check-double text-[10px] text-zinc-500"></i></div></div></div></div></div>);
  const renderImageGrid = (label: string, images: string[], max: number, type: 'style' | 'character' | 'logo', inputRef: React.RefObject<HTMLInputElement>) => ( /* same */ <div className="space-y-3"><div className="flex justify-between items-center"><label className="text-[10px] uppercase text-zinc-500 font-bold">{label} ({images.length}/{max})</label>{images.length < max && (<button onClick={() => inputRef.current?.click()} className="text-[10px] bg-white/5 hover:bg-white/10 px-2 py-1 rounded text-zinc-400 hover:text-white transition-colors"><i className="fa-solid fa-plus mr-1"></i> Добавить</button>)}</div><div className="grid grid-cols-4 gap-2">{images.map((img, i) => (<div key={i} className="aspect-square rounded-lg overflow-hidden relative group bg-black/40 border border-white/5"><img src={img} className="w-full h-full object-cover" /><button onClick={() => removeAnyImage(i, type)} className="absolute top-1 right-1 bg-black/60 hover:bg-red-500 text-white w-5 h-5 rounded-full flex items-center justify-center text-[10px] opacity-0 group-hover:opacity-100 transition-all"><i className="fa-solid fa-xmark"></i></button></div>))}{images.length < max && (<div onClick={() => inputRef.current?.click()} className="aspect-square rounded-lg border border-dashed border-white/10 flex flex-col items-center justify-center text-zinc-600 hover:text-zinc-400 hover:border-white/20 cursor-pointer transition-all bg-white/5"><i className="fa-solid fa-image text-lg mb-1"></i><span className="text-[9px]">Upload</span></div>)}</div><input type="file" multiple ref={inputRef} className="hidden" onChange={(e) => handleAnyImageUpload(e, type)} accept="image/*" /></div>);
  const renderEditor = () => ( /* same */ <div className="flex-1 flex flex-col h-full overflow-hidden animate-fade-in"><div className="px-6 py-4 border-b border-white/5 flex items-center gap-4 bg-white/5"><div className="w-10 h-10 rounded-full bg-black border border-white/10 overflow-hidden flex-shrink-0">{activeBrandId !== 'default' && brands.find(b=>b.id === activeBrandId)?.avatarUrl ? (<img src={brands.find(b=>b.id === activeBrandId)?.avatarUrl} className="w-full h-full object-cover" />) : (<div className="w-full h-full flex items-center justify-center bg-zinc-800"><i className="fa-solid fa-user-astronaut text-zinc-500"></i></div>)}</div><div className="flex-1"><label className="text-[10px] uppercase font-bold text-zinc-500 block mb-1">Активный Бренд</label><select value={activeBrandId} onChange={e => setActiveBrandId(e.target.value)} className="bg-transparent text-white font-medium text-sm outline-none w-full cursor-pointer"><option value="default" className="text-black">Стандартный (Без личности)</option>{brands.map(b => <option key={b.id} value={b.id} className="text-black">{b.name}</option>)}</select></div></div><div className="flex-1 overflow-y-auto p-6 space-y-6"><div className="space-y-2"><label className="text-xs font-bold text-zinc-500 uppercase">О чем написать?</label><div className="flex gap-2"><textarea value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} className="glass-input flex-1 p-3 rounded-xl text-white text-sm h-12 resize-none leading-tight placeholder-zinc-600 focus:h-24 transition-all" placeholder="Например: 3 совета по React..." onKeyDown={e => { if(e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleGenerateText(); }} /><button onClick={handleGenerateText} disabled={!aiPrompt} className="bg-white text-black w-12 h-12 rounded-xl flex items-center justify-center hover:bg-zinc-200 transition-colors disabled:opacity-50 shadow-lg"><i className="fa-solid fa-paper-plane"></i></button></div></div><div className="space-y-2 flex-1 flex flex-col min-h-[300px]"><div className="flex justify-between items-end"><label className="text-xs font-bold text-zinc-500 uppercase">Текст поста</label><span className="text-[10px] text-zinc-600">{post.text.length} chars</span></div><textarea value={post.text} onChange={(e) => setPost({...post, text: e.target.value})} className="glass-input flex-1 w-full p-4 rounded-xl text-zinc-200 text-base leading-relaxed resize-none font-sans" placeholder="Текст поста появится здесь..." /></div><div className="space-y-2"><div className="flex justify-between items-center"><label className="text-xs font-bold text-zinc-500 uppercase">Медиа</label><div className="flex gap-2"><button onClick={openImageGenModal} className="text-xs bg-accent-gradientStart text-white px-3 py-1.5 rounded-lg font-bold shadow-lg hover:shadow-indigo-500/30 transition-all"><i className="fa-solid fa-wand-magic-sparkles mr-1"></i> AI Art</button><button onClick={() => fileInputRef.current?.click()} className="text-xs bg-white/10 text-zinc-300 px-3 py-1.5 rounded-lg hover:bg-white/20 transition-all"><i className="fa-solid fa-paperclip mr-1"></i></button><input type="file" multiple ref={fileInputRef} className="hidden" onChange={handleFileUpload} accept="image/*,video/*" /></div></div>{post.attachments.length > 0 ? (<div className="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">{post.attachments.map((att, i) => (<div key={att.id} className="relative w-24 h-24 flex-shrink-0 rounded-xl overflow-hidden group bg-black/50 border border-white/10">{att.type === 'video' ? <video src={att.data} className="w-full h-full object-cover" /> : <img src={att.data} className="w-full h-full object-cover" />}<div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-all gap-2 backdrop-blur-sm">{att.type === 'photo' && (<button onClick={() => handleRedrawAttachment(att.id)} className="w-8 h-8 rounded-full bg-accent-purple text-white flex items-center justify-center hover:scale-110 transition-transform shadow-lg border border-white/20" title="Перерисовать в стиле бренда"><i className="fa-solid fa-paintbrush"></i></button>)}<button onClick={() => removeAttachment(att.id)} className="w-8 h-8 rounded-full bg-white/10 text-red-400 flex items-center justify-center hover:bg-red-500 hover:text-white transition-colors"><i className="fa-solid fa-trash"></i></button></div></div>))}</div>) : (<div className="h-24 border border-dashed border-white/10 rounded-xl flex items-center justify-center text-zinc-600 text-sm bg-white/5">Нет медиа файлов</div>)}</div></div><div className="p-6 border-t border-white/5 bg-black/20"><button onClick={handleSendPost} disabled={!post.text && post.attachments.length === 0} className="w-full bg-white text-black font-bold py-4 rounded-xl text-lg hover:bg-zinc-200 transition-all shadow-xl disabled:opacity-50 flex items-center justify-center gap-2 transform active:scale-95"><i className="fa-brands fa-telegram text-blue-500 text-2xl"></i> Опубликовать</button></div></div>);
  const renderRewriter = () => ( /* same */ <div className="flex-1 flex flex-col h-full overflow-hidden animate-fade-in"><div className="p-6 border-b border-white/5 flex justify-between items-center bg-white/5"><div><h2 className="text-xl font-bold text-white">Лента Telegram</h2><p className="text-xs text-zinc-500">Последние посты из канала</p></div><div className="flex gap-2"><button onClick={() => handleRefreshFeed()} className="bg-white/10 hover:bg-white/20 text-white p-2 rounded-lg transition-colors"><i className={`fa-solid fa-rotate ${isRefreshingFeed ? 'fa-spin' : ''}`}></i></button></div></div><div className="p-6 border-b border-white/5"><label className="text-xs font-bold text-zinc-500 uppercase mb-2 block">Ручной ввод исходника</label><div className="flex gap-2"><textarea value={manualSourceText} onChange={(e) => setManualSourceText(e.target.value)} placeholder="Вставьте текст новости или поста сюда..." className="glass-input flex-1 p-3 rounded-xl text-white text-sm h-16 resize-none" /><button onClick={() => { if(!manualSourceText) return; const fakeMsg: any = { text: manualSourceText, media: [], id: 'manual' }; setPreviewMsg(fakeMsg); }} disabled={!manualSourceText} className="bg-white text-black px-4 rounded-xl font-bold hover:bg-zinc-200 disabled:opacity-50"><i className="fa-solid fa-arrow-right"></i></button></div></div><div className="flex-1 overflow-y-auto p-6 space-y-4">{incomingMsgs.length === 0 && (<div className="text-center text-zinc-500 py-10"><i className="fa-regular fa-newspaper text-4xl mb-3 opacity-30"></i><p>Нет сообщений. Нажмите Обновить.</p></div>)}{incomingMsgs.map(msg => (<div key={msg.id} className="bg-white/5 border border-white/5 rounded-2xl p-4 hover:border-white/10 transition-colors cursor-pointer group" onClick={() => setPreviewMsg(msg)}><div className="flex justify-between items-start mb-2"><div className="flex items-center gap-2"><span className="text-[10px] bg-white/10 text-zinc-300 px-1.5 py-0.5 rounded uppercase font-bold">{msg.fromChat}</span><span className="text-[10px] text-zinc-600">{new Date(msg.date * 1000).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span></div><button className="text-xs bg-accent-blue text-black px-3 py-1 rounded-full font-bold opacity-0 group-hover:opacity-100 transition-opacity">Выбрать</button></div><div className="line-clamp-3 text-sm text-zinc-300 mb-3 leading-relaxed">{msg.text || <em className="text-zinc-600">Только медиа</em>}</div>{msg.media.length > 0 && (<div className="flex gap-1 overflow-hidden h-16 rounded-lg">{msg.media.slice(0, 4).map((m, i) => (<div key={i} className="bg-black flex-1 flex items-center justify-center relative"><i className={`fa-solid ${m.type === 'video' ? 'fa-video' : 'fa-image'} text-zinc-600`}></i></div>))}{msg.media.length > 4 && (<div className="bg-black/50 flex items-center justify-center text-xs font-bold text-white flex-1">+{msg.media.length - 4}</div>)}</div>)}</div>))}</div></div>);
  const renderAutoPost = () => ( /* same */ <div className="flex flex-col md:flex-row h-full animate-fade-in"><div className="w-full md:w-1/2 border-r border-white/5 p-6 overflow-y-auto space-y-8"><div><h3 className="text-sm font-bold text-zinc-500 uppercase tracking-wider mb-4">Настройки Бренда</h3><div className="glass-panel p-4 rounded-xl space-y-4"><select value={autoConfig.brandId} onChange={(e) => setAutoConfig(prev => ({...prev, brandId: e.target.value}))} className="w-full bg-black/40 border border-white/10 text-white p-3 rounded-lg text-sm"><option value="default">Стандартный (без персоны)</option>{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select><div className="flex items-center gap-2 border-t border-white/5 pt-4"><input type="checkbox" id="includeSources" checked={autoConfig.includeSources} onChange={(e) => setAutoConfig(prev => ({...prev, includeSources: e.target.checked}))} className="w-4 h-4 rounded bg-black/40 border-white/20 checked:bg-accent-blue" /><label htmlFor="includeSources" className="text-xs text-zinc-300 font-medium cursor-pointer select-none">Указывать источник (ссылки)</label></div></div></div><div><h3 className="text-sm font-bold text-zinc-500 uppercase tracking-wider mb-4">Режим Работы</h3><div className="glass-panel p-4 rounded-xl space-y-6"><div className="flex flex-col gap-3"><div className="flex items-center gap-3"><input type="checkbox" checked={autoConfig.isImmediateActive} onChange={(e) => setAutoConfig(prev => ({...prev, isImmediateActive: e.target.checked}))} className="w-5 h-5 rounded border-white/20 bg-black/40 checked:bg-accent-purple" /><div className="flex-1"><label className="text-sm font-medium text-white">Слушатель (Бот)</label><p className="text-xs text-zinc-400">Моментально обрабатывает новые сообщения.</p></div></div>{autoConfig.isImmediateActive && (<div className="mt-2 grid grid-cols-2 gap-3 pl-8 animate-fade-in"><div className="space-y-1"><label className="text-[10px] text-zinc-500 uppercase font-bold">Фото:</label><select value={autoConfig.mediaAction} onChange={(e) => setAutoConfig(prev => ({...prev, mediaAction: e.target.value as any}))} className="w-full bg-black/40 border border-white/10 text-zinc-300 p-2 rounded-lg text-xs"><option value="create_new">Создать новое</option><option value="redraw">Перерисовать</option><option value="keep">Оставить</option></select></div><div className="space-y-1"><label className="text-[10px] text-zinc-500 uppercase font-bold">Видео:</label><select value={autoConfig.videoAction} onChange={(e) => setAutoConfig(prev => ({...prev, videoAction: e.target.value as any}))} className="w-full bg-black/40 border border-white/10 text-zinc-300 p-2 rounded-lg text-xs"><option value="keep">Оставлять</option><option value="delete">Удалять</option></select></div></div>)}</div><div className="h-px bg-white/5 w-full"></div><div className="flex flex-col gap-3"><div className="flex items-center gap-3"><input type="checkbox" checked={autoConfig.isScheduledActive} onChange={(e) => setAutoConfig(prev => ({...prev, isScheduledActive: e.target.checked}))} className="w-5 h-5 rounded border-white/20 bg-black/40 checked:bg-accent-blue" /><div className="flex-1"><label className="text-sm font-medium text-white">Планировщик</label><p className="text-xs text-zinc-400">Постинг из Базы Знаний.</p></div></div>{autoConfig.isScheduledActive && (<div className="pl-8 animate-fade-in"><div className="flex items-center gap-2 bg-white/5 p-2 rounded-lg w-fit"><span className="text-xs text-zinc-400">Интервал (мин):</span><input type="number" value={autoConfig.scheduleIntervalMinutes} onChange={(e) => setAutoConfig(prev => ({...prev, scheduleIntervalMinutes: parseInt(e.target.value) || 60}))} min="10" className="w-16 bg-black border border-white/10 rounded text-center text-white text-sm" /></div></div>)}</div></div></div><div className="pt-4 pb-20 md:pb-0"><button onClick={() => setAutoConfig(prev => ({...prev, isActive: !prev.isActive}))} className={`w-full py-4 rounded-xl font-bold text-lg shadow-lg transition-all ${autoConfig.isActive ? 'bg-red-500/20 text-red-500 border border-red-500/50 hover:bg-red-500/30' : 'bg-green-500/20 text-green-500 border border-green-500/50 hover:bg-green-500/30'}`}>{autoConfig.isActive ? <><i className="fa-solid fa-stop mr-2"></i> Остановить</> : <><i className="fa-solid fa-play mr-2"></i> Запустить</>}</button>{autoConfig.isActive && <p className="text-center text-xs text-zinc-500 mt-2 animate-pulse">Не закрывайте эту вкладку, чтобы бот работал.</p>}</div></div><div className="w-full md:w-1/2 p-6 flex flex-col bg-[#0c0c0e]"><div className="flex justify-between items-center mb-4"><h3 className="text-sm font-bold text-zinc-500 uppercase tracking-wider">Логи и Статус</h3><button onClick={() => setAutoLogs([])} className="text-xs text-zinc-600 hover:text-white">Очистить</button></div><div className="flex-1 bg-black/40 rounded-xl border border-white/5 p-4 font-mono text-xs overflow-y-auto space-y-2 custom-scrollbar shadow-inner min-h-[300px]">{autoLogs.length === 0 && <span className="text-zinc-700">Ожидание запуска...</span>}{autoLogs.map(log => (<div key={log.id} className="flex gap-2 animate-fade-in"><span className="text-zinc-600">[{new Date(log.timestamp).toLocaleTimeString()}]</span><span className={`${log.type === 'error' ? 'text-red-400' : log.type === 'success' ? 'text-green-400' : log.type === 'action' ? 'text-blue-400' : 'text-zinc-300'}`}>{log.type === 'action' && '> '}{log.message}</span></div>))}</div></div></div>);
  const renderBranderList = () => ( /* same */ <div className="p-6 h-full flex flex-col animate-fade-in"><div className="flex justify-between items-center mb-6"><div><h2 className="text-xl font-bold text-white">Мои Бренды</h2><p className="text-xs text-zinc-500">Персонализированные ИИ-редакторы</p></div><button onClick={() => openBrandForm()} className="bg-white text-black px-4 py-2 rounded-xl font-bold hover:bg-zinc-200 transition-colors flex items-center gap-2 shadow-lg"><i className="fa-solid fa-plus"></i> Создать</button></div><div className="grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto pb-4">{brands.map(brand => (<div key={brand.id} className="bg-white/5 border border-white/5 rounded-2xl p-5 hover:border-white/20 transition-all group relative overflow-hidden cursor-pointer" onClick={() => openBrandForm(brand)}><div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity"><button onClick={(e) => handleDeleteBrand(e, brand.id)} className="w-8 h-8 bg-red-500/20 text-red-400 rounded-lg flex items-center justify-center hover:bg-red-500 hover:text-white transition-colors"><i className="fa-solid fa-trash"></i></button></div><div className="flex items-center gap-4 mb-4"><div className="w-16 h-16 rounded-full bg-black border border-white/10 flex-shrink-0 overflow-hidden"><img src={brand.avatarUrl} className="w-full h-full object-cover" /></div><div><h3 className="font-bold text-white text-lg leading-tight">{brand.name}</h3><div className="flex gap-2 mt-1"><span className="text-[10px] bg-white/10 text-zinc-300 px-1.5 py-0.5 rounded">{brand.knowledgeBase.length} docs</span><span className="text-[10px] bg-white/10 text-zinc-300 px-1.5 py-0.5 rounded">{brand.styleImages.length + brand.characterImages.length + brand.logoImages.length} imgs</span></div></div></div><p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">{brand.description}</p></div>))}{brands.length === 0 && (<div className="col-span-1 md:col-span-2 border-2 border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center py-16 text-zinc-600 cursor-pointer hover:border-white/30 transition-colors" onClick={() => openBrandForm()}><i className="fa-solid fa-fingerprint text-4xl mb-3"></i><p>Нет созданных брендов</p></div>)}</div></div>);
  const renderBranderForm = () => ( /* same */ <div className="flex flex-col h-full animate-fade-in"><div className="p-6 border-b border-white/5 flex items-center gap-4 bg-white/5"><button onClick={() => setIsBrandMode('list')} className="w-8 h-8 rounded-lg bg-white/5 text-zinc-400 hover:text-white flex items-center justify-center"><i className="fa-solid fa-arrow-left"></i></button><div><h2 className="text-lg font-bold text-white">{editingBrandId ? 'Редактирование' : 'Новый Бренд'}</h2></div><div className="ml-auto flex gap-2"><button onClick={saveBrandPersona} className="bg-white text-black px-6 py-2 rounded-xl font-bold hover:bg-zinc-200 transition-colors">Сохранить</button></div></div><div className="flex-1 overflow-y-auto p-6 space-y-8"><div className="bg-gradient-to-br from-indigo-900/20 to-purple-900/20 p-6 rounded-2xl border border-indigo-500/20"><div className="flex justify-between items-start mb-4"><div><h3 className="text-sm font-bold text-white uppercase tracking-wide flex items-center gap-2"><i className="fa-solid fa-wand-magic-sparkles text-accent-purple"></i> Авто-Анализ</h3><p className="text-xs text-zinc-400 mt-1">Загрузите примеры постов и брендбук.</p></div></div><div className="flex gap-3"><div className="relative flex-1"><input type="file" multiple ref={analysisInputRef} onChange={handleAnalysisFileUpload} className="absolute inset-0 opacity-0 cursor-pointer z-10" accept=".txt,.pdf,.docx,image/*" /><div className="bg-black/40 border border-dashed border-indigo-500/30 rounded-xl p-4 flex items-center justify-center gap-3 text-indigo-300 text-sm hover:bg-black/60 transition-colors"><i className="fa-solid fa-cloud-arrow-up"></i>{analysisFiles.length > 0 ? `${analysisFiles.length} файлов` : 'Загрузить файлы'}</div></div><button onClick={runBrandAnalysis} disabled={analysisFiles.length === 0} className="bg-indigo-600 text-white px-6 rounded-xl font-bold hover:bg-indigo-500 transition-colors disabled:opacity-50">Анализ</button></div></div><div className="space-y-4"><h3 className="text-xs font-bold text-zinc-500 uppercase">Основное</h3><div className="flex gap-4"><div className="w-24 h-24 rounded-full bg-black border border-white/10 flex-shrink-0 relative group overflow-hidden">{brandFormAvatar ? (<img src={brandFormAvatar} className="w-full h-full object-cover" />) : (<div className="w-full h-full flex items-center justify-center text-zinc-700"><i className="fa-solid fa-user"></i></div>)}<button onClick={regenerateBrandAvatar} className="absolute inset-0 bg-black/60 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity"><i className="fa-solid fa-rotate"></i></button></div><div className="flex-1 space-y-3"><input value={brandFormName} onChange={e => setBrandFormName(e.target.value)} placeholder="Название Бренда" className="glass-input w-full p-3 rounded-xl text-white font-bold" /><input value={brandFormDesc} onChange={e => setBrandFormDesc(e.target.value)} placeholder="Краткое описание" className="glass-input w-full p-3 rounded-xl text-zinc-300 text-sm" /></div></div></div><div className="space-y-2"><h3 className="text-xs font-bold text-zinc-500 uppercase">Системный Промпт (Tone of Voice)</h3><textarea value={brandFormPrompt} onChange={e => setBrandFormPrompt(e.target.value)} className="glass-input w-full p-4 rounded-xl text-zinc-300 text-sm h-32 leading-relaxed" placeholder="Опишите, как должен писать ИИ..." /></div><div className="space-y-2"><div className="flex justify-between"><h3 className="text-xs font-bold text-zinc-500 uppercase">Креативность: {brandFormCreativity}/10</h3><span className="text-[10px] text-zinc-400">{brandFormCreativity <= 3 ? "Эксперт" : brandFormCreativity <= 7 ? "Баланс" : "Сторителлер"}</span></div><input type="range" min="0" max="10" value={brandFormCreativity} onChange={e => setBrandFormCreativity(parseInt(e.target.value))} className="w-full accent-accent-purple h-2 bg-white/10 rounded-lg appearance-none cursor-pointer" /></div><div className="space-y-2"><div className="flex justify-between items-center"><h3 className="text-xs font-bold text-zinc-500 uppercase">База Знаний ({brandFormKB.length})</h3><div className="flex items-center gap-3"><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={brandFormWebSearch} onChange={e => setBrandFormWebSearch(e.target.checked)} className="checkbox-input" /><span className="text-xs text-zinc-300">Web</span></label><button onClick={() => kbInputRef.current?.click()} className="text-xs bg-white/10 text-zinc-300 px-3 py-1.5 rounded-lg hover:bg-white/20"><i className="fa-solid fa-upload mr-1"></i> Add</button></div><input type="file" multiple ref={kbInputRef} className="hidden" onChange={handleBrandKBUpload} accept=".txt,.pdf,.docx" /></div><div className="grid grid-cols-1 gap-2">{brandFormKB.map((doc, i) => (<div key={i} className="bg-white/5 p-3 rounded-lg flex justify-between items-center group"><div className="flex items-center gap-3 overflow-hidden"><i className="fa-regular fa-file-lines text-zinc-500"></i><span className="text-xs text-zinc-300 truncate">{doc.name}</span></div><button onClick={() => setBrandFormKB(prev => prev.filter((_, idx) => idx !== i))} className="text-zinc-600 hover:text-red-400"><i className="fa-solid fa-xmark"></i></button></div>))}</div></div><div className="space-y-4 pt-4 border-t border-white/5"><h3 className="text-sm font-bold text-white uppercase tracking-wide">Визуальный Стиль</h3>{renderImageGrid("Стиль (Mood)", brandStyleImages, 9, 'style', styleInputRef)}{renderImageGrid("Персонаж", brandCharacterImages, 3, 'character', charInputRef)}{renderImageGrid("Логотип", brandLogoImages, 2, 'logo', logoInputRef)}</div></div></div>);

  // --- RENDER MAIN ---
  if (!isInApp) {
      return <LandingPage onEnter={() => setIsInApp(true)} />;
  }

  return (
    <div className="flex h-screen w-full bg-bg-main text-zinc-200 font-sans selection:bg-accent-purple/30 selection:text-white">
      {renderOverlay()}
      
      {/* LEFT PANEL (Main App) */}
      <div className="w-full md:w-[55%] flex flex-col border-r border-white/5 bg-bg-panel/50 backdrop-blur-sm relative z-10">
        <header className="px-6 py-4 md:py-6 flex items-center justify-between border-b border-white/5 md:border-none">
            {/* Clickable Logo to return to Landing */}
            <h1 onClick={() => setIsInApp(false)} className="text-xl font-bold text-white tracking-tight flex items-center gap-2 cursor-pointer hover:text-zinc-300 transition-colors">RE:CREATA</h1>
            <nav className="hidden md:flex bg-black/20 p-1 rounded-xl border border-white/5">
                {[
                    {id: 'editor', icon: 'fa-pen-nib', label: 'Редактор'},
                    {id: 'rewriter', icon: 'fa-wand-magic-sparkles', label: 'Рерайт'},
                    {id: 'brander', icon: 'fa-fingerprint', label: 'Бренд'},
                    {id: 'autopost', icon: 'fa-robot', label: 'Автопостинг'}
                ].map(tab => (
                    <button 
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-2 ${activeTab === tab.id ? 'bg-white/10 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300'}`}
                    >
                        <i className={`fa-solid ${tab.icon}`}></i> {tab.label}
                    </button>
                ))}
            </nav>
            <div className="flex gap-4">
                <button onClick={() => setShowProfile(true)} className="text-zinc-500 hover:text-white transition-colors"><i className="fa-solid fa-gear"></i></button>
            </div>
        </header>

        {/* Mobile Navigation */}
        <div className="md:hidden overflow-x-auto p-2 bg-black/40 border-b border-white/5 flex gap-2">
             {[
                {id: 'editor', icon: 'fa-pen-nib', label: 'Редактор'},
                {id: 'rewriter', icon: 'fa-wand-magic-sparkles', label: 'Рерайт'},
                {id: 'brander', icon: 'fa-fingerprint', label: 'Бренд'},
                {id: 'autopost', icon: 'fa-robot', label: 'Авто'}
            ].map(tab => (
                <button 
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex-shrink-0 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap ${activeTab === tab.id ? 'bg-white/10 text-white' : 'text-zinc-500'}`}
                >
                    <i className={`fa-solid ${tab.icon} mr-1`}></i> {tab.label}
                </button>
            ))}
        </div>

        <main className="flex-1 overflow-hidden relative">
            {activeTab === 'editor' && renderEditor()}
            {activeTab === 'rewriter' && renderRewriter()}
            {activeTab === 'brander' && (isBrandMode === 'list' ? renderBranderList() : renderBranderForm())}
            {activeTab === 'autopost' && renderAutoPost()}
        </main>
      </div>
      
      {/* RIGHT PANEL (Preview) - Hidden on Mobile, Visible on Desktop */}
      <div className="hidden md:flex md:w-[45%] bg-[#050505] relative overflow-hidden items-center justify-center border-l border-white/5">
          {renderVisualizer()}
      </div>

      {/* MOBILE PREVIEW FAB & MODAL */}
      <div className="md:hidden">
          <button onClick={() => setShowMobilePreview(true)} className="fixed bottom-6 right-6 w-14 h-14 bg-white text-black rounded-full shadow-2xl flex items-center justify-center z-40 active:scale-95 transition-transform"><i className="fa-solid fa-eye text-xl"></i></button>
          {showMobilePreview && (<div className="fixed inset-0 z-50 bg-black animate-fade-in flex flex-col"><div className="p-4 flex justify-end"><button onClick={() => setShowMobilePreview(false)} className="w-10 h-10 bg-white/10 rounded-full text-white flex items-center justify-center"><i className="fa-solid fa-xmark"></i></button></div><div className="flex-1 overflow-hidden p-4 flex items-center justify-center"><div className="w-full max-w-sm h-full max-h-[80vh]">{renderVisualizer()}</div></div></div>)}
      </div>

      {/* User Profile / Settings Modal */}
      <UserProfileComponent 
          isOpen={showProfile} 
          onClose={() => setShowProfile(false)}
          config={config}
          setConfig={setConfig}
          user={userProfile}
          onUpdateSubscription={handleUpdateSubscription}
          onScanChats={handleScanChats}
          onTestConnection={handleTestConnection}
          testStatus={testStatus}
          isScanning={isScanning}
          foundChats={foundChats}
          scanMessage={scanMessage}
      />
      
      {/* Image Gen Modal */}
      {imgGenConfig.show && ( /* same */ <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-lg animate-fade-in"><div className="bg-[#121212] border border-white/10 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl"><div className="p-5 border-b border-white/10 flex justify-between items-center"><h3 className="text-white font-medium">Генерация Обложки</h3><button onClick={() => setImgGenConfig({...imgGenConfig, show: false})} className="text-zinc-500 hover:text-white"><i className="fa-solid fa-xmark"></i></button></div><div className="p-5 space-y-4"><div className="space-y-1"><label className="text-xs text-zinc-500 font-bold uppercase">Промпт</label>{imgGenConfig.loadingPrompt ? <div className="glass-input w-full p-4 rounded-xl flex items-center justify-center text-zinc-500 text-sm"><i className="fa-solid fa-circle-notch fa-spin mr-2"></i> Создаем промпт...</div> : <textarea value={imgGenConfig.prompt} onChange={e => setImgGenConfig({...imgGenConfig, prompt: e.target.value})} className="glass-input w-full p-3 rounded-xl text-white text-sm h-24 resize-none"/>}</div><div className="space-y-2"><label className="text-xs text-zinc-500 font-bold uppercase">Формат</label><div className="grid grid-cols-4 gap-2">{['1:1', '16:9', '4:3', '9:16'].map(r => <button key={r} onClick={() => setImgGenConfig({...imgGenConfig, ratio: r})} className={`py-2 rounded-lg text-xs font-bold border transition-all ${imgGenConfig.ratio === r ? 'bg-white text-black border-white' : 'bg-white/5 text-zinc-400 border-white/5 hover:bg-white/10'}`}>{r}</button>)}</div></div></div><div className="p-5 border-t border-white/10"><button onClick={confirmGenerateImage} disabled={imgGenConfig.loadingPrompt || !imgGenConfig.prompt} className="w-full bg-gradient-to-r from-pink-500 to-rose-500 text-white font-bold py-3 rounded-xl shadow-lg hover:shadow-pink-500/20 transition-all disabled:opacity-50">Генерировать</button></div></div></div>)}

      {/* Select Post Popup */}
      {previewMsg && ( /* same */ <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-lg animate-fade-in"><div className="bg-[#121212] border border-white/10 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl flex flex-col max-h-[80vh]"><div className="p-4 border-b border-white/10 flex justify-between items-center"><h3 className="text-white font-medium">Выбор сообщения</h3><button onClick={() => setPreviewMsg(null)} className="text-zinc-500 hover:text-white"><i className="fa-solid fa-xmark"></i></button></div><div className="p-4 overflow-y-auto flex-1 space-y-4"><div className="text-sm text-zinc-300 bg-white/5 p-4 rounded-xl border border-white/5">{previewMsg.text || <em>Только медиа</em>}</div>{previewMsg.media.length > 0 && (<div className="grid grid-cols-3 gap-2">{previewMsg.media.map((m, i) => (<div key={i} className="aspect-square bg-zinc-800 rounded-lg overflow-hidden relative flex items-center justify-center bg-black">{m.type === 'video' && previewThumbnails[m.fileId] && previewThumbnails[m.fileId].startsWith('blob') ? <video src={previewThumbnails[m.fileId]} className="w-full h-full object-cover" controls playsInline /> : previewThumbnails[m.fileId] ? <div className="relative w-full h-full"><img src={previewThumbnails[m.fileId]} className="w-full h-full object-cover" /><div className="absolute inset-0 flex items-center justify-center bg-black/30"><i className={`fa-solid ${m.type === 'video' ? 'fa-play' : 'fa-image'} text-white`}></i></div></div> : <div className="text-zinc-600"><i className={`fa-solid ${m.type === 'video' ? 'fa-video' : 'fa-image'}`}></i></div>}</div>))}</div>)}</div><div className="p-4 border-t border-white/10 space-y-3"><select value={popupBrandId} onChange={e => setPopupBrandId(e.target.value)} className="w-full bg-black border border-white/10 text-white p-3 rounded-xl text-sm outline-none"><option value="default">Стандартный стиль</option>{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select><button onClick={() => handleRewrite(previewMsg, popupBrandId)} className="w-full bg-accent-gradientStart text-white font-bold py-3 rounded-xl shadow-lg hover:shadow-indigo-500/30 transition-all">Сделать рерайт</button></div></div></div>)}
    </div>
  );
};

export default App;