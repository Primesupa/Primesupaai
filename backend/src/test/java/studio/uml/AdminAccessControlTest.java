package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AdminAccessControlTest {
    private AuthService.User user(String role) {
        return new AuthService.User("id", "person@example.test", "Person", "", true, role, "ACTIVE");
    }

    @Test void rolesReceiveOnlyTheirIntendedCapabilities() {
        assertTrue(AdminAccessControl.allows(user("SUPER_ADMIN"), AdminAccessControl.Permission.MANAGE_ROLES));
        assertTrue(AdminAccessControl.allows(user("SUPER_ADMIN"), AdminAccessControl.Permission.MANAGE_QUOTAS));
        assertFalse(AdminAccessControl.allows(user("ADMIN"), AdminAccessControl.Permission.MANAGE_QUOTAS));
        assertTrue(AdminAccessControl.allows(user("ADMIN"), AdminAccessControl.Permission.VIEW_USERS));
        assertFalse(AdminAccessControl.allows(user("ADMIN"), AdminAccessControl.Permission.MANAGE_ROLES));
        assertTrue(AdminAccessControl.allows(user("ANALYST"), AdminAccessControl.Permission.VIEW_OVERVIEW));
        assertFalse(AdminAccessControl.allows(user("ANALYST"), AdminAccessControl.Permission.VIEW_USERS));
        assertTrue(AdminAccessControl.allows(user("SUPPORT"), AdminAccessControl.Permission.VIEW_SUPPORT));
        assertFalse(AdminAccessControl.allows(user("SUPPORT"), AdminAccessControl.Permission.VIEW_OVERVIEW));
        assertFalse(AdminAccessControl.allows(user("USER"), AdminAccessControl.Permission.VIEW_OVERVIEW));
    }

    @Test void suspendedAndUnknownUsersAreDeniedByDefault() {
        AuthService.User suspended = new AuthService.User("id", "person@example.test", "Person", "", true, "SUPER_ADMIN", "SUSPENDED");
        assertFalse(AdminAccessControl.allows(suspended, AdminAccessControl.Permission.VIEW_OVERVIEW));
        assertFalse(AdminAccessControl.allows(null, AdminAccessControl.Permission.VIEW_OVERVIEW));
    }

    @Test void superAdminCannotBeGrantedThroughRoleAssignment() {
        assertTrue(AdminAccessControl.assignableRole("USER"));
        assertTrue(AdminAccessControl.assignableRole("ADMIN"));
        assertFalse(AdminAccessControl.assignableRole("SUPER_ADMIN"));
        assertFalse(AdminAccessControl.assignableRole("OWNER"));
    }
}
