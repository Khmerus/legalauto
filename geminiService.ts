import { GoogleGenAI } from "@google/genai";
import { DocumentFile } from "./types";
import { SYSTEM_INSTRUCTION, getPromptByStage } from "./prompts";

/**
 * Анализирует загруженные документы с помощью Gemini AI.
 * Согласно правилам, экземпляр GoogleGenAI создается непосредственно перед вызовом
 * с использованием process.env.API_KEY.
 */
export const analyzeDocuments = async (files: DocumentFile[], stage: string): Promise<string> => {
  // Инициализация строго по инструкции: используем именованный параметр и прямое обращение к process.env.API_KEY
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // Подготовка частей контента (изображения или PDF)
  const fileParts = files.map(file => ({
    inlineData: {
      data: file.base64,
      mimeType: file.mimeType
    }
  }));

  const prompt = getPromptByStage(stage);

  try {
    // Используем модель gemini-3-pro-preview для сложных юридических задач
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: {
        parts: [
          ...fileParts,
          { text: prompt }
        ]
      },
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.1,
        topP: 0.95,
        // Лимит для gemini-3-pro-preview - 32768
        thinkingConfig: { thinkingBudget: 32768 }
      }
    });

    if (!response.text) {
      return "Ошибка: Модель вернула пустой ответ. Пожалуйста, убедитесь, что документы читаемы и не защищены паролем.";
    }

    return response.text;
  } catch (error: any) {
    console.error("Gemini API Error details:", error);
    
    const errorMsg = error.message || String(error);
    
    // Обработка распространенных ошибок ключа и окружения
    if (errorMsg.includes("API key not valid") || errorMsg.includes("API_KEY_INVALID") || errorMsg.includes("403") || errorMsg.includes("401")) {
      return "ОШИБКА АВТОРИЗАЦИИ: Ваш API-ключ недействителен. \n\n" + 
             "1. Убедитесь, что в настройках Vercel переменная называется СТРОГО 'API_KEY'.\n" +
             "2. Проверьте, что ключ создан для проекта с включенным Gemini API в Google AI Studio.\n" +
             "3. После изменения переменных в Vercel обязательно сделайте новый 'Redeploy'.";
    }
    
    if (errorMsg.includes("Requested entity was not found")) {
      return "ОШИБКА МОДЕЛИ: Модель 'gemini-3-pro-preview' недоступна. Попробуйте обновить проект или проверить доступность модели в вашем регионе в Google AI Studio.";
    }

    if (errorMsg.includes("billing")) {
      return "ОШИБКА ОПЛАТЫ: Для использования модели Pro может потребоваться привязка платежного аккаунта (Billing) в Google Cloud / AI Studio.";
    }

    return `Критическая ошибка при анализе: ${errorMsg}`;
  }
};
