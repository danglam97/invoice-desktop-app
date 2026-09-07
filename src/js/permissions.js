const definition = window.InvoicePermissions;
let granted = new Set();
export const setPermissions = (permissions = []) => { granted = new Set(permissions); };
export const can = (permission) => granted.has(permission);
export const any = (...permissions) => permissions.some(can);
export const groups = () => definition.GROUPS;
export const allPermissions = () => definition.ALL;
