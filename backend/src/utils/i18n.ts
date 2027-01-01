
import i18next from "i18next";
import Backend from "i18next-fs-backend";
import path from "path";
import { logger } from "./logger";

// Initialize i18next
i18next.use(Backend).init({
  fallbackLng: "en",                // default language if none is provided
  preload: ["en", "fr"],            // preload these languages at startup
  initAsync: false,                 // load before import returns, so no request sees raw keys
  backend: {
    // path where translation JSON files are stored
    // loadPath: path.join(__dirname, "../locales/{{lng}}/translation.json"),
    loadPath: path.join(process.cwd(), "src/locales/{{lng}}/translation.json"),
  },
  interpolation: {
    escapeValue: false,             // don't escape HTML entities (safe in backend)
  },
}).then(() => {
    logger.debug("i18n initialized");
    logger.debug("Loaded languages", { languages: i18next.languages });
  })
  .catch((err) => logger.error("i18n init error", err));
export default i18next;
