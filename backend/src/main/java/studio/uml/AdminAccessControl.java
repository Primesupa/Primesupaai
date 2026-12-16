package studio.uml;

import java.util.Set;

/** Central role-to-capability policy for the administrative surface. */
final class AdminAccessControl {
    enum Permission { VIEW_OVERVIEW, VIEW_USERS, MANAGE_ROLES, MANAGE_ACCOUNTS, VIEW_SUPPORT, MANAGE_SUPPORT, VIEW_AUDIT, MANAGE_QUOTAS }
    private AdminAccessControl() {}

    static boolean allows(AuthService.User user, Permission permission) {
        if (user == null || permission == null || !"ACTIVE".equals(user.status())) return false;
        String role = user.role() == null ? "USER" : user.role();
        return switch (permission) {
            case VIEW_OVERVIEW -> Set.of("SUPER_ADMIN", "ADMIN", "ANALYST").contains(role);
            case VIEW_USERS -> Set.of("SUPER_ADMIN", "ADMIN").contains(role);
            case MANAGE_ROLES, MANAGE_ACCOUNTS, VIEW_AUDIT, MANAGE_QUOTAS -> "SUPER_ADMIN".equals(role);
            case VIEW_SUPPORT, MANAGE_SUPPORT -> Set.of("SUPER_ADMIN", "ADMIN", "SUPPORT").contains(role);
        };
    }

    static boolean assignableRole(String role) {
        return role != null && Set.of("USER", "SUPPORT", "ANALYST", "ADMIN").contains(role);
    }
}
