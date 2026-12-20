import { jest, describe, test, expect, afterAll, beforeEach } from "@jest/globals";
import { createAuthenticatedAgent } from "./helpers/auth.helper.js";

const mockLogin = jest.fn();
const mockLoginValidator = jest.fn();
const mockGetUserById = jest.fn();
const mockProfile = jest.fn();

beforeEach(() => {
    mockLogin.mockClear();
    mockLoginValidator.mockClear();
    mockGetUserById.mockClear();
    mockProfile.mockClear();
});

jest.unstable_mockModule("../src/services/users.service.js", () => ({
    register: jest.fn(),
    login: mockLogin,
    loginValidator: mockLoginValidator,
    profile: mockProfile
}));

jest.unstable_mockModule(
    "../src/persistence/mongodb/repositories/user.repository.js",
    () => ({
        default: jest.fn().mockImplementation(() => ({
            getById: mockGetUserById
        }))
    })
);

// Middlewares simulados que simplemente llaman a next()
jest.unstable_mockModule(
    "../src/middlewares/rateLimit.js",
    () => ({
        loginRateLimiter: (req, res, next) => next(),
        userRateLimiter: (req, res, next) => next(),
        globalLimiter: (req, res, next) => next()
    })
);

const { default: app, sessionStore } = await import("../src/app.js");
const request = (await import("supertest")).default;

describe("POST /api/v1/users/login", () => {

    test("debería devolver 200 si se solicita un login con un email válido", async () => {

        mockLogin.mockResolvedValue({});

        const response = await request(app)
            .post("/api/v1/users/login")
            .send({
                email: "usuario@test.com"
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            success: true,
            message: "Si el usuario existe se enviará un código de acceso a su email"
        });

        expect(mockLogin).toHaveBeenCalledWith("usuario@test.com");
    });

    test("debería devolver 200 aunque el email no exista", async () => {

        mockLogin.mockResolvedValue(undefined);

        const response = await request(app)
            .post("/api/v1/users/login")
            .send({
                email: "inexistente@test.com"
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            success: true,
            message: "Si el usuario existe se enviará un código de acceso a su email"
        });

        expect(mockLogin).toHaveBeenCalledWith("inexistente@test.com");
    });

});

describe("POST /api/v1/users/login-validator", () => {

    test("debería autenticar al usuario si el código es válido", async () => {

        mockLogin.mockResolvedValue({});
        mockLoginValidator.mockResolvedValue({
            _id: "123456789012345678901234"
        });

        const agent = request.agent(app);

        // Primer paso: solicitar el código
        await agent
            .post("/api/v1/users/login")
            .send({
                email: "usuario@test.com"
            });

        // Segundo paso: validar el código
        const response = await agent
            .post("/api/v1/users/login-validator")
            .send({
                access_code: 123456
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            success: true,
            message: "Login Ok"
        });

        expect(mockLoginValidator).toHaveBeenCalledWith(
            "usuario@test.com",
            123456
        );
    });

});

describe("POST /api/v1/users/logout", () => {

    test("debería devolver 200 si no existe una sesión activa", async () => {

        const response = await request(app)
            .post("/api/v1/users/logout");

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            success: true,
            message: "No había sesión activa"
        });
    });

    test("debería cerrar la sesión y eliminar la cookie", async () => {

        const userId = "123456789012345678901234";

        mockLogin.mockResolvedValue({});
        mockLoginValidator.mockResolvedValue({
            _id: userId
        });

        const agent = await createAuthenticatedAgent(app);

        const response = await agent
            .post("/api/v1/users/logout");

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            success: true,
            message: "Sesión cerrada correctamente"
        });

        expect(response.headers["set-cookie"]).toEqual(
            expect.arrayContaining([
                expect.stringContaining("connect.sid=;")
            ])
        );

        expect(response.headers["set-cookie"]).toEqual(
            expect.arrayContaining([
                expect.stringMatching(/connect\.sid=;.*Expires=Thu, 01 Jan 1970/i)
            ])
        );
    });

    test("debería impedir el acceso a recursos protegidos después del logout", async () => {

        const userId = "123456789012345678901234";

        const mockUser = {
            _id: userId,
            name: "Usuario Test",
            nickname: "usuario",
            email: "usuario@test.com",
            role: "user"
        };

        mockLogin.mockResolvedValue({});
        mockLoginValidator.mockResolvedValue({
            _id: userId
        });

        mockGetUserById.mockResolvedValue(mockUser);
        mockProfile.mockResolvedValue(mockUser);

        const agent = await createAuthenticatedAgent(app);

        // Comprobar que inicialmente tiene acceso
        const profileBeforeLogout = await agent
            .get("/api/v1/users/profile");

        expect(profileBeforeLogout.status).toBe(200);

        // Cerrar sesión
        await agent
            .post("/api/v1/users/logout")
            .expect(200);

        mockProfile.mockClear();

        // Intentar acceder nuevamente
        const profileAfterLogout = await agent
            .get("/api/v1/users/profile");

        expect(profileAfterLogout.status).toBe(401);
        expect(mockProfile).not.toHaveBeenCalled();
    });

    test("debería rechazar la reutilización de una cookie después del logout", async () => {

        const userId = "123456789012345678901234";

        const mockUser = {
            _id: userId,
            name: "Usuario Test",
            nickname: "usuario",
            email: "usuario@test.com",
            role: "user"
        };

        mockLogin.mockResolvedValue({});
        mockLoginValidator.mockResolvedValue({
            _id: userId
        });

        mockGetUserById.mockResolvedValue(mockUser);
        mockProfile.mockResolvedValue(mockUser);

        const agent = request.agent(app);

        const loginResponse = await agent
            .post("/api/v1/users/login")
            .send({ email: "usuario@test.com" })
            .expect(200);

        await agent
            .post("/api/v1/users/login-validator")
            .send({ access_code: 123456 })
            .expect(200);

        // Guardar una copia de la cookie original
        const sessionCookie = loginResponse.headers["set-cookie"]
            .find(cookie => cookie.startsWith("connect.sid="))
            .split(";")[0];

        // Comprobar que la cookie permite acceder
        await request(app)
            .get("/api/v1/users/profile")
            .set("Cookie", sessionCookie)
            .expect(200);

        // Cerrar la sesión original
        await agent
            .post("/api/v1/users/logout")
            .expect(200);

        mockProfile.mockClear();

        // Intentar reutilizar la cookie original
        const response = await request(app)
            .get("/api/v1/users/profile")
            .set("Cookie", sessionCookie);

        expect(response.status).toBe(401);
        expect(mockProfile).not.toHaveBeenCalled();
    });

});

afterAll(async () => {
    await sessionStore.close();
});