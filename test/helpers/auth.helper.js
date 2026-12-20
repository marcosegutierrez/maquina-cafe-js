import request from "supertest";

export const createAuthenticatedAgent = async (
    app,
    email = "usuario@test.com",
    accessCode = 123456
) => {
    const agent = request.agent(app);

    // Primer paso: solicitar login
    await agent
        .post("/api/v1/users/login")
        .send({ email })
        .expect(200);

    // Segundo paso: validar código
    await agent
        .post("/api/v1/users/login-validator")
        .send({ access_code: accessCode })
        .expect(200);

    return agent;
};