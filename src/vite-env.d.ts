/// <reference types="vite/client" />
declare module 'virtual:vault' {
  const vault: import('./data/vault').Vault | null;
  export default vault;
}
declare module 'virtual:seed' {
  const seed: unknown;
  export default seed;
}
