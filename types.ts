
export interface TelegramConfig {
  botToken: string;
  chatId: string;
}

export type MediaType = 'photo' | 'video';

export interface MediaAttachment {
  id: string;
  type: MediaType;
  data: string; // Base64 or Blob URL (Main Content)
  thumbnail?: string; // Blob URL for the thumbnail image (for videos)
  file?: File; // For manually uploaded files
  mimeType?: string; // Explicit mime type
  telegramFileId?: string; // The original file_id from Telegram (for Reposting without re-upload)
}

export interface PostState {
  text: string;
  attachments: MediaAttachment[];
  isLoading: boolean;
  loadingProgress: number; // 0 to 100
  loadingStep: string; // "Downloading media...", etc.
  status: 'idle' | 'generating_text' | 'generating_image' | 'sending' | 'success' | 'error';
  statusMessage?: string;
}

export interface GenerationOptions {
  prompt: string;
  aspectRatio: '1:1' | '16:9' | '4:3';
}

export interface IncomingMedia {
  fileId: string;
  thumbFileId?: string; // ID of the thumbnail (if video/doc)
  type: MediaType;
  mimeType?: string; // Capture mime from Telegram update
}

export interface IncomingMessage {
  id: string;
  text: string;
  date: number;
  fromChat?: string;
  media: IncomingMedia[]; // Array of media items
  mediaGroupId?: string;
}

export interface BrandPersona {
  id: string;
  name: string;
  avatarUrl: string; // Base64 image
  systemPrompt: string; // "Editor" (Text Style)
  
  // Knowledge Base (Context)
  knowledgeBase: {name: string, content: string}[];
  useWebSearch: boolean; // Moved here
  creativityLevel: number; // 0 = Strict KB adherence, 10 = Max freedom (1 idea max)

  // Visual Identity (Art Director)
  styleImages: string[]; // Max 9 (Mood, colors, rendering style)
  characterImages: string[]; // Max 3 (Specific character to include)
  logoImages: string[]; // Max 2 (Logo/Symbol to include)
  
  description: string; // Short visible description
  createdAt: number;
}

export interface AutoPostConfig {
    isActive: boolean; // Master Power Switch
    brandId: string;
    
    // Modes (Can be both active)
    isImmediateActive: boolean; // Listener
    isScheduledActive: boolean; // Planner
    
    // Immediate Settings
    mediaAction: 'create_new' | 'redraw' | 'keep'; // create_new = delete old, gen new; redraw = style transfer; keep = repost
    videoAction: 'keep' | 'delete'; // If original has video and we are 'redrawing' or 'creating new', what to do with original video?
    includeSources: boolean; // NEW: Whether to keep links/sources in the output
    
    // Scheduled Settings
    scheduleIntervalMinutes: number;
}

export interface AutoPostLog {
    id: string;
    timestamp: number;
    type: 'info' | 'success' | 'error' | 'action';
    message: string;
}

// --- NEW USER TYPES ---

export type PlanType = 'demo' | 'start' | 'smart' | 'star';

export interface UserSubscription {
    plan: PlanType;
    postsUsed: number;
    postsLimit: number;
    expiresAt: number; // Timestamp
}

export interface UserProfile {
    id: string;
    email: string;
    phone: string;
    subscription: UserSubscription;
}