import { jest, describe, test, expect, afterAll } from "@jest/globals";

const mockUserLogin = jest.fn();
const mockUserLoginValidator = jest.fn();
const mockCreateOrder = jest.fn();

jest.unstable_mockModule("../src/services/users.service.js", () => ({
    register: jest.fn(),
    login: mockUserLogin,
    loginValidator: mockUserLoginValidator,
    profile: jest.fn()
}));

jest.unstable_mockModule("../src/services/orders.service.js", () => ({
    createOrder: mockCreateOrder,
    getOrders: jest.fn(),
    getAllOrders: jest.fn(),
    getOrderById: jest.fn(),
    cancelOrder: jest.fn(),
    deleteOrder: jest.fn(),
    confirmOrder: jest.fn()
}));

const { default: app } = await import("../src/app.js");
const { sessionStore } = await import("../src/app.js");
const request = (await import("supertest")).default;

describe("POST /api/v1/orders", () => {

    test("debería crear una orden asociada a un usuario autenticado", async () => {

        const userId = "123456789012345678901234";

        const mockOrder = {
            _id: "987654321098765432109876",
            drink: "Cafe",
            sugar: 2,
            userId,
            status: "pending",
            timestampFormatted: "10/12/2026"
        };

        mockUserLogin.mockResolvedValue({});
        mockUserLoginValidator.mockResolvedValue({
            _id: userId
        });

        mockCreateOrder.mockResolvedValue(mockOrder);

        const agent = request.agent(app);

        // Primer paso: solicitar login
        await agent
            .post("/api/v1/users/login")
            .send({
                email: "usuario@test.com"
            });

        // Segundo paso: validar código
        await agent
            .post("/api/v1/users/login-validator")
            .send({
                access_code: 123456
            });

        // Tercer paso: crear orden autenticado
        const response = await agent
            .post("/api/v1/orders")
            .send({
                drink: "Cafe",
                sugar: 2
            });

        expect(response.status).toBe(201);

        expect(response.body.order.userId).toBe(userId);

        expect(mockCreateOrder).toHaveBeenCalledWith(
            {
                drink: "Cafe",
                sugar: 2
            },
            userId
        );

    });

    test("debería crear una orden correctamente como invitado", async () => {

        const mockOrder = {
            _id: "123456789012345678901234",
            drink: "Cafe",
            sugar: 2,
            userId: null,
            status: "pending",
            timestampFormatted: "10/12/2026"
        };

        mockCreateOrder.mockResolvedValue(mockOrder);

        const response = await request(app)
            .post("/api/v1/orders")
            .send({
                drink: "Cafe",
                sugar: 2
            });

        expect(response.status).toBe(201);

        expect(response.body).toEqual({
            success: true,
            message: "Orden creada exitosamente",
            order: {
                id: "123456789012345678901234",
                drink: "Cafe",
                sugar: 2,
                userId: null,
                status: "pending",
                timestamp: "10/12/2026"
            }
        });

        expect(mockCreateOrder).toHaveBeenCalledWith({
            drink: "Cafe",
            sugar: 2
        });

    });

    test("debería devolver 400 si la bebida es inválida", async () => {
        const response = await request(app)
            .post("/api/v1/orders")
            .send({
                drink: "Agua",
                sugar: 2
            });

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            success: false,
            msg: "Bebida inválida"
        });
    });

});

afterAll(async () => {
    await sessionStore.close();
});