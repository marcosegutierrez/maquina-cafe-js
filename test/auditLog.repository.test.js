import { jest, describe, test, expect, beforeEach } from "@jest/globals";

const mockCountDocuments = jest.fn();
const mockFind = jest.fn();

const mockSort = jest.fn();
const mockSkip = jest.fn();
const mockLimit = jest.fn();

const mockSave = jest.fn();
const mockAuditLogModel = jest.fn();

jest.unstable_mockModule(
    "../src/persistence/mongodb/models/auditLog.model.js",
    () => ({
        AuditLogModel: Object.assign(
            mockAuditLogModel.mockImplementation(() => ({
                save: mockSave
            })),
            {
                countDocuments: mockCountDocuments,
                find: mockFind
            }
        )
    })
);

const { default: AuditLogRepository } = await import(
    "../src/persistence/mongodb/repositories/auditLog.repository.js"
);

const AuditLogMng = new AuditLogRepository();

beforeEach(() => {
    mockCountDocuments.mockReset();
    mockFind.mockReset();

    mockSort.mockReset();
    mockSkip.mockReset();
    mockLimit.mockReset();

    mockSave.mockReset();
    mockAuditLogModel.mockClear();
});

describe("AuditLogRepository", () => {

    test("getAll debería devolver los registros y la información de paginación", async () => {

        const mockLogs = [
            { action: "STATUS_CHANGE" },
            { action: "SOFT_DELETE" }
        ];

        mockCountDocuments.mockResolvedValue(2);

        mockLimit.mockResolvedValue(mockLogs);
        mockSkip.mockReturnValue({ limit: mockLimit });
        mockSort.mockReturnValue({ skip: mockSkip });
        mockFind.mockReturnValue({ sort: mockSort });

        const result = await AuditLogMng.getAll(1, 10, "-createdAt");

        expect(mockCountDocuments).toHaveBeenCalledWith({});
        expect(mockFind).toHaveBeenCalledWith({});
        expect(mockSort).toHaveBeenCalledWith("-createdAt");
        expect(mockSkip).toHaveBeenCalledWith(0);
        expect(mockLimit).toHaveBeenCalledWith(10);

        expect(result).toEqual({
            page: 1,
            limit: 10,
            total: 2,
            totalPages: 1,
            data: mockLogs
        });
    });

    test("getAll debería calcular correctamente el offset de la página", async () => {

        mockCountDocuments.mockResolvedValue(25);

        mockLimit.mockResolvedValue([]);

        mockSkip.mockReturnValue({ limit: mockLimit });
        mockSort.mockReturnValue({ skip: mockSkip });
        mockFind.mockReturnValue({ sort: mockSort });

        const result = await AuditLogMng.getAll(2, 10, "-createdAt");

        expect(mockSkip).toHaveBeenCalledWith(10);
        expect(mockLimit).toHaveBeenCalledWith(10);

        expect(result.page).toBe(2);
        expect(result.total).toBe(25);
        expect(result.totalPages).toBe(3);
    });

    test("create debería construir y guardar un registro de auditoría", async () => {

        const log = {
            entity: "order",
            entityId: "507f1f77bcf86cd799439011",
            action: "SOFT_DELETE",
            from: "pending",
            to: "SOFT_DELETE",
            reason: "Prueba de pedido"
        };

        const userId = "507f1f77bcf86cd799439012";

        const savedLog = {
            ...log,
            performedBy: userId,
            _id: "507f1f77bcf86cd799439013"
        };

        mockSave.mockResolvedValue(savedLog);

        const result = await AuditLogMng.create(log, userId);

        expect(mockAuditLogModel).toHaveBeenCalledWith({
            entity: "order",
            entityId: "507f1f77bcf86cd799439011",
            action: "SOFT_DELETE",
            from: "pending",
            to: "SOFT_DELETE",
            performedBy: userId,
            reason: "Prueba de pedido"
        });

        expect(mockSave).toHaveBeenCalledWith({
            session: undefined
        });

        expect(result).toEqual(savedLog);
    });

    test("create debería propagar el error si falla el guardado", async () => {

        const log = {
            entity: "order",
            entityId: "507f1f77bcf86cd799439011",
            action: "SOFT_DELETE",
            from: "pending",
            to: "SOFT_DELETE",
            reason: "Prueba de pedido"
        };

        const userId = "507f1f77bcf86cd799439012";

        const error = new Error("Error de base de datos");

        mockSave.mockRejectedValue(error);

        await expect(
            AuditLogMng.create(log, userId)
        ).rejects.toThrow("Error de base de datos");

        expect(mockSave).toHaveBeenCalledWith({
            session: undefined
        });
    });
});