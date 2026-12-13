import { jest, describe, test, expect, afterAll, beforeEach } from "@jest/globals";

const mockUserLogin = jest.fn();
const mockUserLoginValidator = jest.fn();
const mockCreateOrder = jest.fn();
const mockGetUserById = jest.fn();
const mockGetOrders = jest.fn();


beforeEach(() => {
    mockCreateOrder.mockClear();
    mockGetOrders.mockClear();
});

jest.unstable_mockModule("../src/services/users.service.js", () => ({
    register: jest.fn(),
    login: mockUserLogin,
    loginValidator: mockUserLoginValidator,
    profile: jest.fn()
}));

jest.unstable_mockModule("../src/services/orders.service.js", () => ({
    createOrder: mockCreateOrder,
    getOrders: mockGetOrders,
    getAllOrders: jest.fn(),
    getOrderById: jest.fn(),
    cancelOrder: jest.fn(),
    deleteOrder: jest.fn(),
    confirmOrder: jest.fn()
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

describe("POST /api/v1/orders", () => {

    test("debería devolver 400 si el azúcar es negativo", async () => {
        const response = await request(app)
            .post("/api/v1/orders")
            .send({ drink: "Cafe", sugar: -1 });

        expect(response.status).toBe(400);
        expect(mockCreateOrder).not.toHaveBeenCalled();
    });

    test("debería devolver 400 si el azúcar no es un número", async () => {
        const response = await request(app)
            .post("/api/v1/orders")
            .send({ drink: "Cafe", sugar: "2" });

        expect(response.status).toBe(400);
        expect(mockCreateOrder).not.toHaveBeenCalled();
    });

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

describe("GET /api/v1/orders", () => {
    test("debería devolver 401 si el usuario no está autenticado", async () => {
        const response = await request(app)
            .get("/api/v1/orders");

        expect(response.status).toBe(401);
    });

    test("debería permitir consultar órdenes a un usuario autenticado", async () => {
        const userId = "123456789012345678901234";

        mockUserLogin.mockResolvedValue({});
        mockUserLoginValidator.mockResolvedValue({ _id: userId });

        mockGetUserById.mockResolvedValue({
            _id: userId,
            role: "user"
        });

        mockGetOrders.mockResolvedValue({
            data: []
        });

        const agent = request.agent(app);

        await agent
            .post("/api/v1/users/login")
            .send({ email: "usuario@test.com" });

        await agent
            .post("/api/v1/users/login-validator")
            .send({ access_code: 123456 });

        const response = await agent
            .get("/api/v1/orders");

        expect(response.status).toBe(200);
        expect(mockGetUserById).toHaveBeenCalledWith(userId);
        expect(mockGetOrders).toHaveBeenCalledWith(
            userId,
            undefined,
            undefined,
            undefined
        );

    });

    test("debería recibir correctamente los parámetros de paginación y ordenamiento", async () => {
        const userId = "123456789012345678901234";

        mockUserLogin.mockResolvedValue({});
        mockUserLoginValidator.mockResolvedValue({ _id: userId });

        mockGetUserById.mockResolvedValue({
            _id: userId,
            role: "user"
        });

        mockGetOrders.mockResolvedValue({
            data: []
        });

        const agent = request.agent(app);

        await agent
            .post("/api/v1/users/login")
            .send({ email: "usuario@test.com" });

        await agent
            .post("/api/v1/users/login-validator")
            .send({ access_code: 123456 });

        const response = await agent
            .get("/api/v1/orders?page=2&limit=10&sort=timestamp");

        expect(response.status).toBe(200);

        expect(mockGetOrders).toHaveBeenCalledWith(
            userId,
            2,
            10,
            "timestamp"
        );
    });

    test("debería devolver 400 si la página es inválida", async () => {
        const userId = "123456789012345678901234";

        mockUserLogin.mockResolvedValue({});
        mockUserLoginValidator.mockResolvedValue({ _id: userId });

        mockGetUserById.mockResolvedValue({
            _id: userId,
            role: "user"
        });

        const agent = request.agent(app);

        await agent
            .post("/api/v1/users/login")
            .send({ email: "usuario@test.com" });

        await agent
            .post("/api/v1/users/login-validator")
            .send({ access_code: 123456 });

        const response = await agent
            .get("/api/v1/orders?page=0");

        expect(response.status).toBe(400);
        expect(mockGetOrders).not.toHaveBeenCalled();
    });
});

afterAll(async () => {
    await sessionStore.close();
});