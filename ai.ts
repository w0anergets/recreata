import { GoogleGenAI, Type } from "@google/genai";
import { BrandPersona } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Helper: specific error mapping
const handleAiError = (error: any, context: string) => {
    const msg = error.message || '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
        throw new Error("QUOTA_EXCEEDED");
    }
    if (msg.includes('400') || msg.includes('INVALID_ARGUMENT')) {
         console.error(`Invalid Argument in ${context}:`, error);
         throw new Error("INVALID_REQUEST_PARAMS");
    }
    if (msg.includes('SAFETY') || msg.includes('BLOCKLIST') || msg.includes('PROHIBITED')) {
        throw new Error("SAFETY_BLOCK");
    }
    
    console.error(`AI Error (${context}):`, error);
    throw error;
};

// Helper: Clean meta-commentary from AI response
const cleanAiOutput = (text: string): string => {
    if (!text) return "";
    
    let cleaned = text;
    
    // Remove common prefixes like "Here is the text:", "Вот пост:", etc.
    const prefixes = [
        /^(Here is|Here's|Вот|Предлагаю|Держи|Смотри).*?(text|post|draft|текст|пост|вариант|отполированный).*?:/im,
        /^Sure, here is.*?:\s*/im,
        /^Ok, here.*?:\s*/im,
        /^Ready!.*?:\s*/im,
        /^Готово.*?:\s*/im,
        /^Конечно.*?:\s*/im
    ];

    for (const prefix of prefixes) {
        cleaned = cleaned.replace(prefix, '');
    }

    // Remove markdown code blocks if the AI wrapped the whole thing in ```html ... ```
    cleaned = cleaned.replace(/^```(html|xml|markdown)?/i, '').replace(/```$/, '');

    return cleaned.trim();
};

// Helper: Prepare KB context string
const getKBContext = (persona?: BrandPersona): string => {
    if (!persona || !persona.knowledgeBase || persona.knowledgeBase.length === 0) return "";
    
    let context = "--- BRAND KNOWLEDGE BASE (SOURCE MATERIALS) ---\n";
    let count = 0;
    // Reduced limit to prevent RPC/XHR errors on large payloads
    const SAFE_LIMIT = 30000; 
    
    for (const doc of persona.knowledgeBase) {
        if (count > SAFE_LIMIT) {
            context += `\n[...Remaining documents truncated...]`;
            break;
        }
        context += `\n=== DOCUMENT: ${doc.name} ===\n${doc.content}\n`;
        count += doc.content.length;
    }
    context += "\n--- END KNOWLEDGE BASE ---\n";
    return context;
};

// Helper: Generate Creativity Instruction based on Slider (0-10)
const getCreativityInstruction = (level: number = 0): string => {
    // Level 0-3: Strict / Expert (Current behavior)
    if (level <= 3) {
        return `
        STRICT KNOWLEDGE BASE ADHERENCE (Level ${level}/10):
        - You are an expert talking to other experts.
        - Heavily rely on the Knowledge Base.
        - It is acceptable to use specific terms, jargon, and "keys" from the text without over-explaining them.
        - Density of information should be HIGH.
        `;
    }
    // Level 4-7: Balanced / Bridge
    else if (level <= 7) {
        return `
        BALANCED APPROACH (Level ${level}/10):
        - Use the Knowledge Base, but DO NOT overwhelm the reader.
        - LIMIT yourself to 3-5 key concepts/terms per post.
        - IMPORTANT: If you use a specific term (e.g., "BANI", "Halo Effect") or a "key" from the text, you MUST briefly explain it in simple words.
        - Don't just list facts; connect them to the reader's life.
        `;
    }
    // Level 8-10: Storyteller / Low Density
    else {
        return `
        MAXIMUM ACCESSIBILITY & STORYTELLING (Level ${level}/10):
        - Treat the Knowledge Base purely as *inspiration*.
        - RULE OF ONE: Pick ONLY ONE single insight, fact, or idea from the text and expand on it.
        - DO NOT dump multiple terms or keys. 
        - If you use a complex term, use a metaphor to explain it.
        - The goal is to be easy to read for a total beginner.
        - Simplify, simplify, simplify.
        `;
    }
};

// --- THE FINAL SECRET EDITOR (FSE) ---
const runFinalPolish = async (draftText: string, persona?: BrandPersona): Promise<string> => {
    try {
        const systemInstruction = `
            You are the "Final Secret Editor" (FSE) for a top-tier Telegram Channel.
            YOUR GOAL: Make the text "digestible", smooth, and highly readable for a modern audience.
            THE "TENNIS BALL" PRINCIPLE:
            - Don't throw 10 balls at the reader at once. If the draft tries to say too much, simplify it.
            - Ensure one thought flows logically into the next.
            RULES:
            1. DO NOT change the facts.
            2. DO NOT change the core "Voice" or "Style" defined below.
            3. DO Remove unnecessary fluff, clunky phrases, or "robot-speak".
            4. DO Fix pacing. If it feels too breathless, break it up. If it drags, tighten it.
            5. Keep HTML formatting (<b>, <i>, <a href>).
            6. CRITICAL: OUTPUT ONLY THE CONTENT. NO "Here is your text", "Ready", or meta-commentary. Just the post.
            ${persona ? `PRESERVE THIS BRAND VOICE: ${persona.systemPrompt}` : ''}
        `;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash', 
            contents: `Here is the DRAFT text. Polish it:\n\n${draftText}`,
            config: { systemInstruction }
        });

        return cleanAiOutput(response.text || draftText);
    } catch (e) {
        // If polish fails (e.g. quota), return draft instead of failing completely
        console.warn("FSE Polish failed, returning draft:", e);
        return cleanAiOutput(draftText);
    }
};

// --- Helper: Generate Text ---
export const generatePostText = async (
    prompt: string, 
    currentText: string = '', 
    persona?: BrandPersona, 
    hasMedia: boolean = false,
    useSearch: boolean = false
): Promise<string> => {
  try {
    const limitInstruction = hasMedia 
        ? "CRITICAL STRICT LIMIT: The final output MUST be under 900 characters (including spaces and HTML tags)." 
        : "LENGTH LIMIT: The output MUST be under 4000 characters.";

    const kbContext = getKBContext(persona);
    const creativityInstruction = getCreativityInstruction(persona?.creativityLevel || 0);

    const baseSystemPrompt = `
      You are an expert Telegram Channel Editor.
      Task: Write a DRAFT post in RUSSIAN based on the user request.
      Format: HTML (<b>, <i>, <a href>). Add emojis.
      Constraint: Output ONLY the post content. No introductory text.
    `;

    let systemInstruction = persona 
      ? `
        ${baseSystemPrompt}
        IMPORTANT: You are behaving as a specific Brand Editor named "${persona.name}".
        Follow these TEXT STYLE RULES strictly:
        ${persona.systemPrompt}
        
        ${creativityInstruction}

        ${kbContext}
      ` 
      : baseSystemPrompt;

    systemInstruction += `\n\n${limitInstruction}`;
    const userContent = `Request: "${prompt}".\nCurrent Text: "${currentText}"`;

    const tools: any[] = [];
    if (useSearch || persona?.useWebSearch) {
        tools.push({ googleSearch: {} });
        systemInstruction += `\n\nWEB RESEARCH ENABLED. List sources at the bottom.`;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: userContent,
      config: { 
          systemInstruction,
          tools: tools.length > 0 ? tools : undefined
      }
    });

    let text = response.text || "";

    if ((useSearch || persona?.useWebSearch) && response.candidates?.[0]?.groundingMetadata?.groundingChunks) {
        const chunks = response.candidates[0].groundingMetadata.groundingChunks;
        const links: string[] = [];
        chunks.forEach((c: any) => {
            if (c.web?.uri && c.web?.title) links.push(`<a href="${c.web.uri}">${c.web.title}</a>`);
        });
        if (links.length > 0 && !text.includes('href=')) { 
             text += `\n\n🔍 Источники: ${links.slice(0, 3).join(', ')}`;
        }
    }

    return await runFinalPolish(text, persona);
  } catch (error) {
    handleAiError(error, "generatePostText");
    throw error;
  }
};

// --- Helper: Rewrite Content ---
export const rewriteContent = async (sourceText: string, persona?: BrandPersona, hasMedia: boolean = false): Promise<string> => {
  try {
    const limitInstruction = hasMedia 
        ? "CRITICAL STRICT LIMIT: The rewritten text MUST be under 900 characters." 
        : "LENGTH LIMIT: The rewritten text MUST be under 4000 characters.";

    const kbContext = getKBContext(persona);
    const creativityInstruction = getCreativityInstruction(persona?.creativityLevel || 0);

    const baseSystemPrompt = `
      Task: Act as a professional Copywriter. REWRITE the text to make it unique and engaging.
      Language: RUSSIAN. Format: Telegram HTML tags.
      Constraint: Output ONLY the rewritten post. No meta commentary.
    `;

    let systemInstruction = persona 
      ? `
        ${baseSystemPrompt}
        IMPORTANT: You are acting as the Brand Editor "${persona.name}".
        Style: ${persona.systemPrompt}
        
        ${creativityInstruction}

        ${kbContext}
      ` 
      : baseSystemPrompt;
    
    systemInstruction += `\n\n${limitInstruction}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Source Text: "${sourceText}"`,
      config: { systemInstruction }
    });

    return await runFinalPolish(response.text || "", persona);
  } catch (error) {
    handleAiError(error, "rewriteContent");
    throw error;
  }
};

// --- Helper: Shorten Content ---
export const shortenContent = async (text: string, maxLength: number, persona?: BrandPersona): Promise<string> => {
  try {
    const systemInstruction = `
      Task: Shorten text to strictly under ${maxLength} characters.
      Language: RUSSIAN. Preserve meaning and HTML formatting.
      Constraint: Output ONLY the text.
      ${persona ? `Style: ${persona.systemPrompt}` : ''}
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Text: "${text}"`,
      config: { systemInstruction }
    });

    return cleanAiOutput(response.text || "");
  } catch (error) {
    handleAiError(error, "shortenContent");
    throw error;
  }
};

// --- Helper: Generate Topic ---
export const generateTopicFromKB = async (kbContent: string, usedTopics: string[] = []): Promise<string> => {
    try {
        const safeContent = kbContent.substring(0, 30000); // Reduced limit

        const systemInstruction = `
            Task: Identify ONE specific, engaging topic or insight derived from this text.
            Constraints: DO NOT repeat topics: ${usedTopics.join('; ')}.
        `;

        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: `KB: """${safeContent}"""`,
            config: { systemInstruction }
        });
        
        return cleanAiOutput(response.text || "Write an interesting fact about our industry.");
    } catch (e) {
        console.error("KB Analysis Error:", e);
        return "Write an interesting post based on the company knowledge base.";
    }
};

// --- Helper: Image Prompt ---
export const createImagePromptFromText = async (postText: string): Promise<string> => {
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: `
                Read this: "${postText.substring(0, 1000)}"
                Task: Create a VERY SHORT, CONCISE Subject-Only prompt for an image generator (Max 20 words, English).
                Describe SUBJECT and COMPOSITION only. NO styles.
            `
        });
        return cleanAiOutput(response.text || "A creative abstract composition representing the topic.");
    } catch (e) {
        return "A creative abstract composition.";
    }
};

// --- Helper: Generate Image ---
export const generatePostImage = async (
    subjectPrompt: string, 
    aspectRatio: string = "1:1", 
    styleImages: string[] = [], 
    characterImages: string[] = [], 
    logoImages: string[] = [], 
    referenceImage?: string 
): Promise<string> => {
  try {
    const parts: any[] = [];
    
    // Robust Base64 Parser
    const parseBase64 = (input: string) => {
        if (!input || input.length < 100) return null; // Too short to be valid image
        
        let data = input;
        let mime = 'image/jpeg';
        
        if (input.includes('data:') && input.includes(';base64,')) {
            const split = input.split(';base64,');
            mime = split[0].split(':')[1];
            data = split[1];
        } else if (input.includes(',')) {
             data = input.split(',')[1];
        }
        
        return { mime, data };
    };
    
    const cleanPrompt = subjectPrompt && subjectPrompt.trim() !== "" ? subjectPrompt : "A creative abstract composition";
    let instructions = `TASK: Generate an image based on the SUBJECT: "${cleanPrompt}".\n`;

    const addImages = (label: string, imgs: string[], instruction: string) => {
        if (imgs && imgs.length > 0) {
            let addedCount = 0;
            const labelPart = { text: `${label}:` };
            const imgParts: any[] = [];
            
            for (const b64 of imgs) {
                const parsed = parseBase64(b64);
                if (parsed) {
                    imgParts.push({ inlineData: { mimeType: parsed.mime, data: parsed.data } });
                    addedCount++;
                }
            }
            
            if (addedCount > 0) {
                instructions += `\n${instruction}\n`;
                parts.push(labelPart);
                parts.push(...imgParts);
            }
        }
    };

    addImages("STYLE REFERENCE IMAGES", styleImages, "STYLE INSTRUCTION: Strictly apply visual style/mood from these references.");
    addImages("CHARACTER REFERENCE IMAGES", characterImages, "CHARACTER INSTRUCTION: The subject must look like this character.");
    addImages("LOGO REFERENCE IMAGES", logoImages, "LOGO INSTRUCTION: Incorporate this logo symbol.");

    if (referenceImage) {
        const parsed = parseBase64(referenceImage);
        if (parsed) {
            instructions += `\nCOMPOSITION INSTRUCTION: Redraw the COMPOSITION REFERENCE image provided below. Keep layout, apply style.\n`;
            parts.push({ text: "COMPOSITION REFERENCE IMAGE:" });
            parts.push({ inlineData: { mimeType: parsed.mime, data: parsed.data } });
        }
    }

    parts.push({ text: instructions });

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: { parts },
      config: {
        imageConfig: { aspectRatio: aspectRatio as any }
      },
    });

    if (response.candidates?.[0]) {
        const c = response.candidates[0];
        if (c.finishReason === 'SAFETY' || c.finishReason === 'BLOCKLIST' || c.finishReason === 'PROHIBITED_CONTENT') {
             throw new Error("SAFETY_BLOCK");
        }
    }

    if (response.candidates?.[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        }
      }
    }
    
    throw new Error("No image data found in response");
  } catch (error: any) {
    handleAiError(error, "generatePostImage");
    throw error;
  }
};

// --- Analyze Assets ---
export const analyzeBrandAssets = async (
  textSamples: string[], 
  imageSamples: string[]
): Promise<{ name: string; systemPrompt: string; avatarPrompt: string }> => {
  try {
    const parts: any[] = [];
    if (textSamples.length > 0) {
      parts.push({ text: `Text Samples:\n${textSamples.join('\n---\n')}` });
    }
    parts.push({ text: `Act as a Brand Strategist. Analyze samples. Output JSON: name, systemPrompt, avatarPrompt.`});

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: { parts: parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            systemPrompt: { type: Type.STRING },
            avatarPrompt: { type: Type.STRING },
          },
          required: ["name", "systemPrompt", "avatarPrompt"]
        }
      }
    });

    const json = JSON.parse(response.text || "{}");
    if (!json.name) throw new Error("Invalid analysis result");
    return json;
  } catch (error) {
    handleAiError(error, "analyzeBrandAssets");
    throw error;
  }
};