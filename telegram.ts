/**
 * Handles communication with Telegram Bot API
 * Includes CORS proxy fallback for browser-based usage
 */

import { IncomingMessage, MediaType, MediaAttachment } from "../types";

// --- HELPERS ---

const resolveBlob = async (dataUrl: string): Promise<Blob> => {
    // Case 1: Browser Blob URL (blob:http://...)
    if (dataUrl.startsWith('blob:')) {
        try {
            const res = await fetch(dataUrl);
            const blob = await res.blob();
            return blob;
        } catch (e) {
            console.error("Failed to fetch blob url:", e);
            throw new Error("Не удалось прочитать файл. Попробуйте выбрать его снова.");
        }
    }

    // Case 2: Base64 Data URL (data:image/png;base64,...)
    if (dataUrl.startsWith('data:')) {
        try {
            const arr = dataUrl.split(',');
            const mime = arr[0].match(/:(.*?);/)?.[1] || 'application/octet-stream';
            const bstr = atob(arr[1]);
            let n = bstr.length;
            const u8arr = new Uint8Array(n);
            while (n--) {
                u8arr[n] = bstr.charCodeAt(n);
            }
            return new Blob([u8arr], { type: mime });
        } catch (e) {
            console.error("Failed to convert base64:", e);
            throw new Error("Ошибка обработки изображения (Base64).");
        }
    }

    throw new Error("Неизвестный формат данных файла");
};

const cleanTelegramHTML = (html: string): string => {
    if (!html) return "";
    let text = html;

    // 1. Convert Line Breaks & Paragraphs
    text = text.replace(/<br\s*\/?>/gi, '\n');
    text = text.replace(/<\/p>/gi, '\n');
    text = text.replace(/<p[^>]*>/gi, ''); // Remove opening p tags
    text = text.replace(/<\/div>/gi, '\n');
    text = text.replace(/<div[^>]*>/gi, '');

    // 2. Headings -> Bold + Newline
    text = text.replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, '\n<b>$1</b>\n');

    // 3. Lists
    text = text.replace(/<li[^>]*>/gi, '• ');
    text = text.replace(/<\/li>/gi, '\n');
    text = text.replace(/<\/?ul[^>]*>/gi, '');
    text = text.replace(/<\/?ol[^>]*>/gi, '');

    // 4. Convert Semantic Tags to Telegram Tags
    text = text.replace(/<strong[^>]*>/gi, '<b>').replace(/<\/strong>/gi, '</b>');
    text = text.replace(/<em[^>]*>/gi, '<i>').replace(/<\/em>/gi, '</i>');
    text = text.replace(/<ins[^>]*>/gi, '<u>').replace(/<\/ins>/gi, '</u>');
    text = text.replace(/<del[^>]*>/gi, '<s>').replace(/<\/del>/gi, '</s>');
    text = text.replace(/<strike[^>]*>/gi, '<s>').replace(/<\/strike>/gi, '</s>');
    
    // Handle span bold/italic (common in copy-paste)
    text = text.replace(/<span[^>]*style="[^"]*font-weight:\s*bold[^"]*"[^>]*>(.*?)<\/span>/gi, '<b>$1</b>');
    text = text.replace(/<span[^>]*style="[^"]*font-style:\s*italic[^"]*"[^>]*>(.*?)<\/span>/gi, '<i>$1</i>');

    // 5. PROTECT VALID TAGS
    // We replace valid tags with placeholders to safely escape other characters
    const placeholders: {uuid: string, original: string}[] = [];
    
    const protect = (tagRegex: RegExp) => {
        text = text.replace(tagRegex, (match) => {
            const uuid = `{{MEM_PROTECT_${placeholders.length}}}`;
            placeholders.push({uuid, original: match});
            return uuid;
        });
    };

    // Protect <a> tags specifically (with href)
    // Basic regex for <a href="...">...</a>
    protect(/<a\s+href="[^"]*">/gi);
    protect(/<\/a>/gi);
    
    // Protect simple tags
    ['b', 'i', 'u', 's', 'code', 'pre'].forEach(tag => {
        protect(new RegExp(`<${tag}>`, 'gi'));
        protect(new RegExp(`<\/${tag}>`, 'gi'));
    });

    // 6. ESCAPE SPECIAL CHARACTERS
    // Any <, >, & left over are content, not tags, and must be escaped
    text = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    // 7. RESTORE placeholders
    placeholders.forEach(p => {
        text = text.replace(p.uuid, p.original);
    });
    
    return text.trim();
};

const stripHtml = (html: string): string => {
   const tmp = document.createElement("DIV");
   tmp.innerHTML = html;
   return tmp.textContent || tmp.innerText || "";
};

const fetchWithProxy = async (url: string, options?: RequestInit): Promise<Response> => {
    const TIMEOUT = 60000; // 60s timeout for media uploads
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT);

    try {
        const response = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(id);
        return response;
    } catch (e: any) {
        clearTimeout(id);
        // Retry with proxy on CORS or Network failures
        if (e.message === 'Failed to fetch' || e.name === 'TypeError' || e.message.includes('NetworkError')) {
            const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(url)}`;
            return await fetch(proxyUrl, options);
        }
        throw e;
    }
};

// --- API METHODS ---

export const testConnection = async (botToken: string): Promise<boolean> => {
    if (!botToken) return false;
    try {
        const res = await fetchWithProxy(`https://api.telegram.org/bot${botToken.trim()}/getMe`);
        const data = await res.json();
        return data.ok;
    } catch (e) {
        return false;
    }
};

export const getChatInfo = async (botToken: string, chatId: string): Promise<{ title: string, photoUrl?: string } | null> => {
    try {
        const res = await fetchWithProxy(`https://api.telegram.org/bot${botToken.trim()}/getChat?chat_id=${chatId.trim()}`);
        const data = await res.json();
        
        if (!data.ok || !data.result) return null;
        
        const result = data.result;
        let photoUrl = undefined;

        if (result.photo && result.photo.small_file_id) {
            // Download the small photo
            const fileRes = await downloadTelegramFile(botToken, result.photo.small_file_id, 'image/jpeg');
            if (fileRes) {
                photoUrl = fileRes.data;
            }
        }

        return {
            title: result.title || result.username || result.first_name || 'Channel',
            photoUrl
        };
    } catch (e) {
        console.error("GetChatInfo Error", e);
        return null;
    }
};

export const resetWebhook = async (botToken: string): Promise<boolean> => {
    try {
        const res = await fetchWithProxy(`https://api.telegram.org/bot${botToken.trim()}/deleteWebhook?drop_pending_updates=false`);
        const data = await res.json();
        return data.ok;
    } catch (e) {
        return false;
    }
};

export const getRecentChats = async (botToken: string): Promise<Array<{id: string, title: string, type: string}>> => {
    try {
        const res = await fetchWithProxy(`https://api.telegram.org/bot${botToken.trim()}/getUpdates?limit=50&offset=-50`);
        const data = await res.json();
        if (!data.ok) return [];

        const chats = new Map();
        data.result.forEach((update: any) => {
            const extract = (obj: any) => {
                if (obj?.chat) {
                    chats.set(obj.chat.id, {
                        id: String(obj.chat.id),
                        title: obj.chat.title || obj.chat.username || `ID: ${obj.chat.id}`,
                        type: obj.chat.type
                    });
                }
            };
            extract(update.message);
            extract(update.channel_post);
            extract(update.my_chat_member);
        });
        return Array.from(chats.values());
    } catch (e) {
        return [];
    }
};

export const getIncomingMessages = async (botToken: string): Promise<IncomingMessage[]> => {
    try {
        const res = await fetchWithProxy(`https://api.telegram.org/bot${botToken.trim()}/getUpdates?limit=50&offset=-50`);
        if (res.status === 409) return [];
        const data = await res.json();
        if (!data.ok || !data.result) return [];

        const messagesMap = new Map<string, IncomingMessage>();
        const orderedIds: string[] = [];

        data.result.forEach((update: any) => {
            const msg = update.message;
            if (!msg || msg.chat.type !== 'private') return;

            const updateId = String(update.update_id);
            const mediaGroupId = msg.media_group_id;
            
            let mediaItem: any = null;
            if (msg.photo) mediaItem = { fileId: msg.photo[msg.photo.length - 1].file_id, type: 'photo' };
            if (msg.video) mediaItem = { fileId: msg.video.file_id, thumbFileId: msg.video.thumb?.file_id, type: 'video', mimeType: msg.video.mime_type };
            if (msg.document?.mime_type?.startsWith('video')) mediaItem = { fileId: msg.document.file_id, type: 'video', mimeType: msg.document.mime_type };

            const text = msg.text || msg.caption || '';
            const fromChat = msg.forward_from_chat?.title || 'Unknown';

            if (mediaGroupId && messagesMap.has(mediaGroupId)) {
                const existing = messagesMap.get(mediaGroupId)!;
                if (mediaItem) existing.media.push(mediaItem);
                if (text && !existing.text) existing.text = text;
            } else {
                const id = mediaGroupId || updateId;
                if (!messagesMap.has(id)) orderedIds.push(id);
                messagesMap.set(id, {
                    id, text, date: msg.date, fromChat,
                    media: mediaItem ? [mediaItem] : [],
                    mediaGroupId
                });
            }
        });
        return orderedIds.map(id => messagesMap.get(id)!).reverse();
    } catch (e) {
        return [];
    }
};

export const downloadTelegramFile = async (botToken: string, fileId: string, knownMimeType?: string): Promise<{ data: string, type: string, mimeType: string } | null> => {
    try {
        const cleanToken = botToken.trim();
        const pathRes = await fetchWithProxy(`https://api.telegram.org/bot${cleanToken}/getFile?file_id=${fileId}`);
        const pathData = await pathRes.json();
        if (!pathData.ok) return null;

        const url = `https://api.telegram.org/file/bot${cleanToken}/${pathData.result.file_path}`;
        const blobRes = await fetchWithProxy(url);
        const blob = await blobRes.blob();
        
        return { 
            data: URL.createObjectURL(blob), 
            type: blob.type.startsWith('video') ? 'video' : 'photo',
            mimeType: blob.type 
        };
    } catch (e) {
        return null;
    }
};

// --- CORE SENDING LOGIC ---

// Advanced Splitter: Prefers splitting at paragraphs (\n\n), then lines (\n), then spaces.
const splitTextSmart = (text: string, limit: number): string[] => {
    const chunks: string[] = [];
    let remaining = text;

    while (remaining.length > 0) {
        if (remaining.length <= limit) {
            chunks.push(remaining);
            break;
        }

        let splitIndex = -1;
        const searchZone = remaining.substring(0, limit);

        // 1. Try split at paragraph (double newline)
        // We look for the last occurrence in the safe zone
        const lastPara = searchZone.lastIndexOf('\n\n');
        if (lastPara > limit * 0.5) { 
            splitIndex = lastPara + 2; 
        }

        // 2. If no paragraph, try single newline
        if (splitIndex === -1) {
            const lastLine = searchZone.lastIndexOf('\n');
            if (lastLine > limit * 0.5) {
                splitIndex = lastLine + 1;
            }
        }

        // 3. If no newline, try space
        if (splitIndex === -1) {
            const lastSpace = searchZone.lastIndexOf(' ');
            if (lastSpace > 0) {
                splitIndex = lastSpace + 1;
            }
        }

        // 4. Force split if no delimiters found
        if (splitIndex === -1) {
            splitIndex = limit;
        }

        chunks.push(remaining.substring(0, splitIndex));
        remaining = remaining.substring(splitIndex);
    }

    return chunks;
};

export const sendToTelegram = async (
  botToken: string, 
  chatId: string, 
  rawText: string, 
  attachments: MediaAttachment[]
): Promise<{ ok: boolean; result?: any; error?: string }> => {
  
  // 1. INPUT SANITIZATION
  const cleanToken = botToken?.trim();
  const cleanChatId = chatId?.trim();

  if (!cleanToken) return { ok: false, error: "Токен бота не заполнен." };
  if (!cleanChatId) return { ok: false, error: "ID чата не заполнен." };

  const baseUrl = `https://api.telegram.org/bot${cleanToken}`;
  const cleanHtml = cleanTelegramHTML(rawText);
  const hasAttachments = attachments && attachments.length > 0;

  // SAFE LIMITS
  const CAPTION_LIMIT = 950;  
  const MESSAGE_LIMIT = 3900; 

  // --- 2. PREPARE ASSETS ---
  const preparedAttachments: { blob: Blob, type: string, fileId?: string }[] = [];
  
  try {
      if (hasAttachments) {
          for (const att of attachments) {
              if (att.telegramFileId) {
                  preparedAttachments.push({ blob: new Blob([]), type: att.type, fileId: att.telegramFileId });
              } else {
                  const blob = await resolveBlob(att.data);
                  if (blob.size === 0) throw new Error("Файл пуст (0 байт).");

                  // Auto-correct type based on blob mime to prevent Telegram API errors
                  let finalType = att.type;
                  if (blob.type.includes('video')) finalType = 'video';
                  if (blob.type.includes('image')) finalType = 'photo';
                  
                  preparedAttachments.push({ blob, type: finalType });
              }
          }
      }
  } catch (e: any) {
      return { ok: false, error: `Ошибка подготовки файлов: ${e.message}` };
  }

  // --- 3. PLAN STRATEGY ---
  
  let mediaPayload: { type: 'single' | 'album', data: any } | null = null;
  let textQueue: string[] = [];

  const fitsInCaption = hasAttachments && cleanHtml.length <= CAPTION_LIMIT;

  if (hasAttachments) {
      if (fitsInCaption) {
          mediaPayload = { 
              type: preparedAttachments.length > 1 ? 'album' : 'single', 
              data: { caption: cleanHtml } 
          };
      } else {
          mediaPayload = { 
              type: preparedAttachments.length > 1 ? 'album' : 'single', 
              data: { caption: '' } 
          };
          
          if (cleanHtml.length > MESSAGE_LIMIT) {
              const plain = stripHtml(cleanHtml);
              textQueue = splitTextSmart(plain, MESSAGE_LIMIT);
          } else {
              textQueue = [cleanHtml]; 
          }
      }
  } else {
      if (cleanHtml.length > MESSAGE_LIMIT) {
          const plain = stripHtml(cleanHtml);
          textQueue = splitTextSmart(plain, MESSAGE_LIMIT);
      } else {
          textQueue = [cleanHtml];
      }
  }

  // --- 4. EXECUTE QUEUE ---

  const sendFormData = async (method: string, formData: FormData) => {
      const res = await fetchWithProxy(`${baseUrl}/${method}`, { method: 'POST', body: formData });
      const json = await res.json();
      
      if (!json.ok) {
           if (json.description?.includes('chat not found')) {
               throw new Error(`Чат не найден. Проверьте ID: "${cleanChatId}"`);
           }
           if (json.description?.includes('Unauthorized')) {
               throw new Error(`Ошибка доступа. Проверьте Токен бота.`);
           }
      }
      return json;
  };

  try {
      // PHASE A: SEND MEDIA
      if (mediaPayload) {
          const formData = new FormData();
          formData.append('chat_id', cleanChatId);

          if (mediaPayload.type === 'single') {
              const item = preparedAttachments[0];
              const method = item.type === 'video' ? 'sendVideo' : 'sendPhoto';
              const field = item.type === 'video' ? 'video' : 'photo';
              
              if (item.fileId) {
                  formData.append(field, item.fileId);
              } else {
                  const ext = item.type === 'video' ? 'mp4' : 'jpg';
                  formData.append(field, item.blob, `file.${ext}`);
              }
              
              if (mediaPayload.data.caption) {
                  formData.append('caption', mediaPayload.data.caption);
                  formData.append('parse_mode', 'HTML');
              }

              let res = await sendFormData(method, formData);

              if (!res.ok && mediaPayload.data.caption) {
                  console.warn("Media caption failed, retrying without caption.");
                  // Fallback: Try plain text caption if HTML failed
                  formData.set('caption', stripHtml(mediaPayload.data.caption));
                  formData.delete('parse_mode');
                  
                  res = await sendFormData(method, formData);
                  
                  if (!res.ok) {
                       // Last resort: Send media without caption, put text in queue
                       formData.delete('caption');
                       res = await sendFormData(method, formData);
                       if (res.ok) {
                           textQueue.unshift(mediaPayload.data.caption);
                       }
                  }
              }

              if (!res.ok) throw new Error(`Ошибка медиа: ${res.description}`);

          } else {
              // Album
              const filesArr: any[] = [];
              for (let i = 0; i < preparedAttachments.length; i++) {
                  const item = preparedAttachments[i];
                  const ext = item.type === 'video' ? 'mp4' : 'jpg';
                  
                  if (item.fileId) {
                      filesArr.push({ type: item.type, media: item.fileId });
                  } else {
                      formData.append(`file${i}`, item.blob, `file${i}.${ext}`);
                      filesArr.push({ type: item.type, media: `attach://file${i}` });
                  }
              }

              if (mediaPayload.data.caption) {
                  filesArr[0].caption = mediaPayload.data.caption;
                  filesArr[0].parse_mode = 'HTML';
              }

              formData.append('media', JSON.stringify(filesArr));
              
              let res = await sendFormData('sendMediaGroup', formData);
              
              if (!res.ok && mediaPayload.data.caption) {
                  const retryFiles = JSON.parse(formData.get('media') as string);
                  // Retry with plain text caption
                  retryFiles[0].caption = stripHtml(mediaPayload.data.caption);
                  delete retryFiles[0].parse_mode;
                  
                  formData.set('media', JSON.stringify(retryFiles));
                  res = await sendFormData('sendMediaGroup', formData);
                  
                  if (!res.ok) {
                      // Last resort: No caption
                      delete retryFiles[0].caption;
                      formData.set('media', JSON.stringify(retryFiles));
                      res = await sendFormData('sendMediaGroup', formData);
                      if (res.ok) {
                          textQueue.unshift(mediaPayload.data.caption);
                      }
                  }
              }

              if (!res.ok) throw new Error(`Ошибка альбома: ${res.description}`);
          }
      }

      // PHASE B: SEND TEXT QUEUE
      for (const textChunk of textQueue) {
          if (!textChunk || !textChunk.trim()) continue;

          const send = async (txt: string, mode?: string) => {
               const body: any = { chat_id: cleanChatId, text: txt };
               if (mode) body.parse_mode = mode;
               
               const res = await fetchWithProxy(`${baseUrl}/sendMessage`, {
                   method: 'POST',
                   headers: { 'Content-Type': 'application/json' },
                   body: JSON.stringify(body)
               });
               const json = await res.json();
               return json;
          };

          // Try HTML if content seems to be html
          let mode = (textChunk === cleanHtml) ? 'HTML' : undefined;
          let res = await send(textChunk, mode);

          // Retry Plain Text if HTML fails
          if (!res.ok && mode === 'HTML') {
              console.warn("HTML message failed, retrying plain text.", res.description);
              const plain = stripHtml(textChunk);
              res = await send(plain, undefined); 
          }
          
          if (!res.ok) throw new Error(`Ошибка текста: ${res.description}`);
      }

      return { ok: true };

  } catch (e: any) {
      console.error(e);
      return { ok: false, error: e.message || "Неизвестная ошибка" };
  }
};