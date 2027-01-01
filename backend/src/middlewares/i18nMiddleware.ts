
import { Request, Response, NextFunction } from "express";
import i18next from "../utils/i18n";
import { logger } from "../utils/logger";



export function i18nMiddleware(req: Request, res: Response, next: NextFunction) {
  let preferredLang = "fr"; // fallback

  const rawHeader = req.headers["accept-language"];
  logger.debug("i18n rawHeader", { rawHeader });
  const headerStr = typeof rawHeader === "string"
    ? rawHeader
    : Array.isArray(rawHeader) && typeof rawHeader[0] === "string"
    ? rawHeader[0]
    : undefined;
  logger.debug("i18n headerStr", { headerStr });
  if (headerStr) {
    const parts = headerStr.split(",");
    if (parts.length > 0 && parts[0]) {
      preferredLang = parts[0].trim();
    }
  }

  const preload = i18next.options?.preload;
  
  logger.debug("i18n preload", { preload });
  const availableLanguages = Array.isArray(preload) ? preload as string[] : ["en"];
  const chosenLang = availableLanguages.includes(preferredLang) ? preferredLang : "en";

  req.language = chosenLang;
  
  logger.debug("i18n chosenLang", { chosenLang });
  i18next.changeLanguage(chosenLang);

  next();
}


