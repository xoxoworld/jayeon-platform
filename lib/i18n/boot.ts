/** localStorage key for the site chrome language ("ko" | "en"). */
export const LANG_KEY = "lang";

/** Runs before first paint so <html lang> matches the saved choice for screen readers. */
export const LANG_BOOT_SCRIPT =
  `(function(){try{if(localStorage.getItem('${LANG_KEY}')==='en')document.documentElement.lang='en'}catch(e){}})()`;
