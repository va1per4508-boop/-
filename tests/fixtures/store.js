// Test-only adapter. Production builds import src/store.js directly.
const scenario = () => globalThis.inventoryTestBackend;
export const backend = {
  auth: {
    getSession: async () => ({ data: { session: scenario().session } }),
    onAuthStateChange: (fn) => {
      scenario().onAuth = fn;
      return { data: { subscription: { unsubscribe() {} } } };
    },
    signOut: async () => scenario().onAuth("SIGNED_OUT", null),
  },
  from: () => ({
    select() {
      return this;
    },
    eq() {
      return this;
    },
    single: async () => {
      scenario().profileReads++;
      return { data: scenario().profile };
    },
  }),
};
export const fetchRemote = () => {
  scenario().fetches++;
  return scenario().fetchRemote();
};
export const saveUIRemote = (...args) => scenario().saveUI(...args);
export const loadDemo = () => {};
export const saveDemo = () => {};
export const addRemote = () => {};
export const moveRemote = () => {};
export const moveDemo = () => {};
export const editRemote = () => {};
export const catalogRemote = () => {};
export const importRemote = () => {};
export const importLegacyRemote = () => {};
export const editLegacyRemote = () => {};
