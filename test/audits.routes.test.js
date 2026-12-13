
import { jest, describe, test, expect, afterAll, beforeEach } from "@jest/globals";

const mockUserLogin = jest.fn();
const mockUserLoginValidator = jest.fn();
const mockGetUserById = jest.fn();
const mockGetAuditsLogs = jest.fn();

beforeEach(() => {
    mockUserLogin.mockClear();
    mockUserLoginValidator.mockClear();
    mockGetUserById.mockClear();
    mockGetAuditsLogs.mockClear();
});

jest.unstable_mockModule("../src/services/users.service.js", () => ({
    register: jest.fn(),
    login: mockUserLogin,
    loginValidator: mockUserLoginValidator,
    profile: jest.fn()
}));

jest.unstable_mockModule("../src/services/audits.service.js", () => ({
    getAuditsLogs: mockGetAuditsLogs
}));

jest.unstable_mockModule(
    "../src/persistence/mongodb/repositories/user.repository.js",
    () => ({
        default: jest.fn().mockImplementation(() => ({
            getById: mockGetUserById
        }))
    })
);

const { default: app } = await import("../src/app.js");
const { sessionStore } = await import("../src/app.js");
const request = (await import("supertest")).default;

describe("GET /api/v1/audits", () => {

    test("debería devolver 401 si el usuario no está autenticado", async () => {
        const response = await request(app)
            .get("/api/v1/audits");

        expect(response.status).toBe(401);
        expect(mockGetAuditsLogs).not.toHaveBeenCalled();
    });

    test("debería devolver 403 si el usuario no es administrador", async () => {
        const userId = "123456789012345678901234";

        mockUserLogin.mockResolvedValue({});
        mockUserLoginValidator.mockResolvedValue({
            _id: userId
        });

        mockGetUserById.mockResolvedValue({
            _id: userId,
            role: "user"
        });

        const agent = request.agent(app);

        // Primer paso: solicitar login
        await agent
            .post("/api/v1/users/login")
            .send({ email: "usuario@test.com" });

        // Segundo paso: validar código
        await agent
            .post("/api/v1/users/login-validator")
            .send({ access_code: 123456 });

        // Tercer paso: intentar consultar auditorías
        const response = await agent
            .get("/api/v1/audits");

        expect(response.status).toBe(403);

        expect(mockGetAuditsLogs).not.toHaveBeenCalled();
    });

    test("debería permitir consultar auditorías a un administrador", async () => {
        const userId = "123456789012345678901234";

        const mockLogs = [
            {
                _id: "111111111111111111111111",
                action: "ORDER_DELETED",
                userId,
                createdAt: "2026-12-10T10:00:00.000Z"
            },
            {
                _id: "222222222222222222222222",
                action: "ORDER_CANCELLED",
                userId,
                createdAt: "2026-12-10T11:00:00.000Z"
            }
        ];

        mockUserLogin.mockResolvedValue({});
        mockUserLoginValidator.mockResolvedValue({
            _id: userId
        });

        mockGetUserById.mockResolvedValue({
            _id: userId,
            role: "admin"
        });

        mockGetAuditsLogs.mockResolvedValue(mockLogs);

        const agent = request.agent(app);

        await agent
            .post("/api/v1/users/login")
            .send({ email: "admin@test.com" });

        await agent
            .post("/api/v1/users/login-validator")
            .send({ access_code: 123456 });

        const response = await agent
            .get("/api/v1/audits");

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            success: true,
            logs: mockLogs
        });

        expect(mockGetAuditsLogs).toHaveBeenCalledWith(
            undefined,
            undefined,
            undefined
        );
    });

    test("debería recibir correctamente los parámetros de paginación y ordenamiento", async () => {
        const userId = "123456789012345678901234";

        mockUserLogin.mockResolvedValue({});
        mockUserLoginValidator.mockResolvedValue({
            _id: userId
        });

        mockGetUserById.mockResolvedValue({
            _id: userId,
            role: "admin"
        });

        mockGetAuditsLogs.mockResolvedValue([]);

        const agent = request.agent(app);

        await agent
            .post("/api/v1/users/login")
            .send({ email: "admin@test.com" });

        await agent
            .post("/api/v1/users/login-validator")
            .send({ access_code: 123456 });

        const response = await agent
            .get("/api/v1/audits?page=2&limit=5&sort=createdAt");

        expect(response.status).toBe(200);

        expect(mockGetAuditsLogs).toHaveBeenCalledWith(
            "2",
            "5",
            "createdAt"
        );
    });

});

afterAll(async () => {
    await sessionStore.close();
});
