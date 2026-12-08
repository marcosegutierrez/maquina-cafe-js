import { jest, describe, test, expect, afterAll } from "@jest/globals";

const mockLogin = jest.fn();
const mockLoginValidator = jest.fn();

jest.unstable_mockModule("../src/services/users.service.js", () => ({
    register: jest.fn(),
    login: mockLogin,
    loginValidator: mockLoginValidator,
    profile: jest.fn()
}));

const { default: app } = await import("../src/app.js");
const { sessionStore } = await import("../src/app.js");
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

afterAll(async () => {
    await sessionStore.close();
});