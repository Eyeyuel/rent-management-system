/* global document */
try {
  var savedScheme = localStorage.getItem('rent.color-scheme');
  if (savedScheme === 'light' || savedScheme === 'dark') {
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', savedScheme);
    }
    document.documentElement.dataset.colorScheme = savedScheme;
  }
  var savedLanguage = localStorage.getItem('rent.language');
  if (savedLanguage === 'en' || savedLanguage === 'am' || savedLanguage === 'ti') {
    document.documentElement.lang = savedLanguage;
  }
} catch {
  // Ignore storage access failures
}
