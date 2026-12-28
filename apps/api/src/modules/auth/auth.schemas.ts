import { z } from 'zod';    

function passwordSchema(message: string) {
    return z.string()
        .min(12, "Password must be at least 12 characters")
        .refine((value) => Buffer.byteLength(value, "utf8") <= 72, message);
}

export const registerSchema = z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
    password: passwordSchema("Password must not exceed 72 bytes"),
    name: z.string().trim().min(1,"Name is required").max(100,"Name must be less than 100 characters"),
}).strict();

export const loginSchema = z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
    password: z.string().min(1,"Password is required"),
});

export const forgotPasswordSchema = z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
});

export const resetPasswordSchema = z.object({
    token: z.string().trim().min(20).max(200),
    password: passwordSchema("Password must not exceed 72 bytes"),
});

export const changeAdminPasswordSchema = z.object({
    currentPassword: z.string().min(1).max(72),
    newPassword: passwordSchema("New password must not exceed 72 bytes"),
}).strict().refine((value) => value.currentPassword !== value.newPassword, {
    message: "New password must be different from the current password",
    path: ["newPassword"],
});

export const acceptAdminInviteSchema = z.object({
    token: z.string().trim().min(20).max(200),
    name: z.string().trim().min(1).max(100),
    password: passwordSchema("Password must not exceed 72 bytes"),
}).strict();

export const setupSchema = z.object({
    setupToken: z.string().min(1).max(500),
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
    password: passwordSchema("Password must not exceed 72 bytes"),
}).strict();

export const verifyEmailSchema = z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
    code: z.string().trim().regex(/^\d{6}$/, "Code must be 6 digits"),
}).strict();

export const resendVerificationSchema = z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
}).strict();
