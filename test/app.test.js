import mongoose from "mongoose";
import { describe, test, expect } from "@jest/globals";

//Test de diagnóstico
describe("Mongoose Model", () => {
    test("debería crear un modelo", () => {
        const schema = new mongoose.Schema(
            {
                name: String
            },
            {
                autoCreate: false,
                autoIndex: false
            }
        );

        const TestModel = mongoose.model("test_model", schema);

        expect(TestModel).toBeDefined();
    });
});