// Build de demonstração/testes: sem Supabase, os dados ficam no browser.
// Usado por: npx ng build --configuration demo
export const environment = {
  supabaseUrl: '',
  supabaseKey: '',
  serviceWorker: false,
};
