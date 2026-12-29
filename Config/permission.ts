// Roles a user can have. PATCH /api/users/:id/role only accepts these values.
// New accounts start as 'customer'.
export const ROLES = ['customer', 'staff', 'admin'];
export const PERMISSIONS: Record<string, string[]> = {
  customer: [],
  staff: ['restaurant:write', 'menu:write', 'order:manage', 'review:moderate', 'driver:manage'],
  admin: ['restaurant:write', 'restaurant:delete', 'menu:write', 'order:manage',
          'review:moderate', 'driver:manage', 'user:manage'],
};

export const hasPermission = (role: string, permission: string): boolean =>
  PERMISSIONS[role]?.includes(permission) ?? false;
