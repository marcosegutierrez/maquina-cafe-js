import request from "supertest";
import { describe, test, expect } from "@jest/globals";
import app from "../src/app.js";
import { afterAll } from "@jest/globals";
import { sessionStore } from "../src/app.js";

describe("POST /api/v1/orders", () => {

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