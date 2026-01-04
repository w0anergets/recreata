import * as pdfjsLib from 'pdfjs-dist';

// Explicitly set the worker source to the CDN URL to ensure it works in the browser environment
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://esm.sh/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs`;

export interface ProcessedFile {
    name: string;
    content: string;
    type: 'text' | 'image';
    size: number;
}

/**
 * Extracts text from a PDF file using pdf.js
 */
const extractTextFromPdf = async (file: File): Promise<string> => {
    try {
        const arrayBuffer = await file.arrayBuffer();
        
        // Load the PDF document
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const pdf = await loadingTask.promise;
        
        let fullText = '';
        const numPages = pdf.numPages;
        
        // Limit pages to prevent browser crash on massive docs (e.g. 500+ pages)
        // 100 pages is usually more than enough for style analysis
        const maxPages = Math.min(numPages, 100); 

        for (let i = 1; i <= maxPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            
            // Join the items with spaces
            const pageText = textContent.items
                .map((item: any) => item.str)
                .join(' ');
            
            fullText += `--- Page ${i} ---\n${pageText}\n\n`;
        }

        if (numPages > maxPages) {
            fullText += `\n[...PDF Truncated after ${maxPages} pages for performance...]`;
        }

        return fullText;
    } catch (e) {
        console.error("PDF Parse Error:", e);
        throw new Error("Не удалось прочитать PDF файл. Возможно, он защищен паролем или поврежден.");
    }
};

/**
 * Main handler to process uploaded files
 */
export const processBrandFile = async (file: File): Promise<ProcessedFile> => {
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';
    
    // 1. Handle Images
    if (isImage) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                resolve({
                    name: file.name,
                    content: reader.result as string,
                    type: 'image',
                    size: file.size
                });
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    // 2. Handle PDF
    if (isPdf) {
        const text = await extractTextFromPdf(file);
        return {
            name: file.name,
            content: text,
            type: 'text',
            size: file.size
        };
    }

    // 3. Handle Plain Text / Other
    // Try to read everything else as text (markdown, txt, json, etc)
    try {
        const text = await file.text();
        return {
            name: file.name,
            content: text,
            type: 'text',
            size: file.size
        };
    } catch (e) {
        throw new Error(`Неизвестный формат файла: ${file.name}`);
    }
};