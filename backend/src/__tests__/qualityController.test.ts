import { Request, Response } from "express";
import { qualityController } from "../controllers/qualityController";
import { AppDataSource } from "../config/data-source";
import { QualityInspection } from "../entity/QualityInspection";
import { User } from "../entity/User";
import { PurchaseOrder } from "../entity/PurchaseOrder";

// Mock dependencies
jest.mock("../config/data-source");
jest.mock("../entity/QualityInspection");
jest.mock("../entity/User");
jest.mock("../entity/PurchaseOrder");

describe.skip("Quality Controller Tests", () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;

  beforeEach(() => {
    // Setup mock request and response
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });

    mockRequest = {
      body: {},
      params: {},
      query: {},
      user: { id: 1, fullName: "Test User" },
    } as any;

    mockResponse = {
      json: mockJson,
      status: mockStatus,
    };

    // Clear all mocks before each test
    jest.clearAllMocks();
  });

  describe("createInspection", () => {
    it("should create a new inspection successfully", async () => {
      // Arrange
      const mockInspectionData = {
        inspection_type: "Incoming",
        status: "Draft",
        priority: "Medium",
        inspector_name: "John Doe",
        inspection_date: new Date().toISOString(),
        item_number: "IT#0001",
        item_description: "Test Item",
        quantity_inspected: 100,
        quantity_passed: 95,
        quantity_failed: 5,
        checklist_items: [
          {
            checklist_item_name: "Visual Inspection",
            checklist_item_type: "Yes/No",
            requirement: "No visible defects",
            result: "Pass",
            passed: true,
            notes: "All items passed",
            sequence: 0,
          },
        ],
        tests: [],
        non_conformances: [],
      };

      mockRequest.body = mockInspectionData;

      const mockInspection = {
        id: 1,
        inspectionNumber: "QC-2024-001",
        ...mockInspectionData,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockRepo = {
        create: jest.fn().mockReturnValue(mockInspection),
        save: jest.fn().mockResolvedValue(mockInspection),
        createQueryBuilder: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[mockInspection], 1]),
        findOne: jest.fn().mockResolvedValue(mockInspection),
        remove: jest.fn().mockResolvedValue(mockInspection),
        count: jest.fn().mockResolvedValue(0),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.createInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(AppDataSource.getRepository).toHaveBeenCalledWith(QualityInspection);
      expect(mockRepo.create).toHaveBeenCalled();
      expect(mockRepo.save).toHaveBeenCalled();
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        message: "Inspection created successfully",
        data: expect.objectContaining({
          id: expect.any(Number),
          inspectionNumber: expect.any(String),
        }),
      });
    });

    it("should return error if required fields are missing", async () => {
      // Arrange
      mockRequest.body = {
        inspection_type: "Incoming",
        // Missing required fields
      };

      // Act
      await qualityController.createInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockJson).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("required"),
      });
    });

    it("should create inspection with related purchase order", async () => {
      // Arrange
      const mockInspectionData = {
        inspection_type: "Incoming",
        status: "Draft",
        inspector_name: "John Doe",
        inspection_date: new Date().toISOString(),
        item_number: "IT#0001",
        related_purchase_order_id: 123,
        checklist_items: [],
        tests: [],
        non_conformances: [],
      };

      mockRequest.body = mockInspectionData;

      const mockPO = { id: 123, poNumber: "PO#0001" };
      const mockInspection = {
        id: 1,
        inspectionNumber: "QC-2024-001",
        ...mockInspectionData,
        relatedPurchaseOrder: mockPO,
      };

      const mockInspectionRepo = {
        create: jest.fn().mockReturnValue(mockInspection),
        save: jest.fn().mockResolvedValue(mockInspection),
      };

      const mockPORepo = {
        findOne: jest.fn().mockResolvedValue(mockPO),
      };

      (AppDataSource.getRepository as jest.Mock)
        .mockReturnValueOnce(mockInspectionRepo)
        .mockReturnValueOnce(mockPORepo);

      // Act
      await qualityController.createInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(AppDataSource.getRepository).toHaveBeenCalledWith(PurchaseOrder);
      expect(mockPORepo.findOne).toHaveBeenCalledWith({
        where: { id: 123 },
      });
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        message: "Inspection created successfully",
        data: expect.objectContaining({
          relatedPurchaseOrder: mockPO,
        }),
      });
    });
  });

  describe("getAllInspections", () => {
    it("should return all inspections", async () => {
      // Arrange
      const mockInspections = [
        {
          id: 1,
          inspectionNumber: "QC-2024-001",
          inspectionType: "Incoming",
          status: "Passed",
          inspectorName: "John Doe",
          itemNumber: "IT#0001",
          createdAt: new Date(),
        },
        {
          id: 2,
          inspectionNumber: "QC-2024-002",
          inspectionType: "Final",
          status: "Failed",
          inspectorName: "Jane Smith",
          itemNumber: "IT#0002",
          createdAt: new Date(),
        },
      ];

      const mockRepo = {
        find: jest.fn().mockResolvedValue(mockInspections),
        createQueryBuilder: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([mockInspections, 1]),
        findOne: jest.fn().mockResolvedValue(mockInspections[0]),
        remove: jest.fn().mockResolvedValue(mockInspections[0]),
        count: jest.fn().mockResolvedValue(0),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.getAllInspections(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockRepo.createQueryBuilder).toHaveBeenCalled();
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        data: mockInspections,
      });
    });

    it("should filter inspections by status", async () => {
      // Arrange
      mockRequest.query = { status: "Passed" };

      const mockInspections = [
        {
          id: 1,
          inspectionNumber: "QC-2024-001",
          status: "Passed",
        },
      ];

      const mockRepo = {
        find: jest.fn().mockResolvedValue(mockInspections),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.getAllInspections(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockRepo.find).toHaveBeenCalled();
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        data: mockInspections,
      });
    });

    it("should handle database errors", async () => {
      // Arrange
      const mockRepo = {
        find: jest.fn().mockRejectedValue(new Error("Database connection failed")),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.getAllInspections(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockStatus).toHaveBeenCalledWith(500);
      expect(mockJson).toHaveBeenCalledWith({
        success: false,
        message: "Database connection failed",
      });
    });
  });

  describe("getInspectionById", () => {
    it("should return inspection by id", async () => {
      // Arrange
      mockRequest.params = { id: "1" };

      const mockInspection = {
        id: 1,
        inspectionNumber: "QC-2024-001",
        inspectionType: "Incoming",
        status: "Passed",
        inspectorName: "John Doe",
        itemNumber: "IT#0001",
        checklistItems: [],
        tests: [],
        nonConformances: [],
        inspectedBy: null,
      };

      const expectedResponseData = {
        ...mockInspection,
        inspected_by_user_name: null,
        relatedDocument: null,
      };

      const mockRepo = {
        findOne: jest.fn().mockResolvedValue(mockInspection),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.getInspectionById(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockRepo.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
        relations: expect.any(Array),
      });
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        data: expectedResponseData,
      });
    });

    it("should return 404 if inspection not found", async () => {
      // Arrange
      mockRequest.params = { id: "999" };

      const mockRepo = {
        findOne: jest.fn().mockResolvedValue(null),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.getInspectionById(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        success: false,
        message: "Inspection not found",
      });
    });
  });

  describe("updateInspection", () => {
    it("should update inspection successfully", async () => {
      // Arrange
      mockRequest.params = { id: "1" };
      mockRequest.body = {
        status: "Passed",
        overall_result: "Pass",
        notes: "Updated notes",
      };

      const existingInspection = {
        id: 1,
        inspectionNumber: "QC-2024-001",
        status: "Draft",
        notes: "Original notes",
      };

      const updatedInspection = {
        ...existingInspection,
        status: "Passed",
        overallResult: "Pass",
        notes: "Updated notes",
      };

      const mockRepo = {
        findOne: jest.fn().mockResolvedValue(existingInspection),
        save: jest.fn().mockResolvedValue(updatedInspection),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.updateInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockRepo.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
        relations: expect.any(Array),
      });
      expect(mockRepo.save).toHaveBeenCalled();
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        message: "Inspection updated successfully",
        data: updatedInspection,
      });
    });

    it("should return 404 if inspection not found for update", async () => {
      // Arrange
      mockRequest.params = { id: "999" };
      mockRequest.body = { status: "Passed" };

      const mockRepo = {
        findOne: jest.fn().mockResolvedValue(null),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.updateInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        success: false,
        message: "Inspection not found",
      });
    });
  });

  describe("deleteInspection", () => {
    it("should delete inspection successfully", async () => {
      // Arrange
      mockRequest.params = { id: "1" };

      const mockInspection = {
        id: 1,
        inspectionNumber: "QC-2024-001",
      };

      const mockRepo = {
        findOne: jest.fn().mockResolvedValue(mockInspection),
        remove: jest.fn().mockResolvedValue(mockInspection),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.deleteInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockRepo.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
      });
      expect(mockRepo.remove).toHaveBeenCalledWith(mockInspection);
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        message: "Inspection deleted successfully",
      });
    });

    it("should return 404 if inspection not found for deletion", async () => {
      // Arrange
      mockRequest.params = { id: "999" };

      const mockRepo = {
        findOne: jest.fn().mockResolvedValue(null),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.deleteInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        success: false,
        message: "Inspection not found",
      });
    });
  });

  describe("approveInspection", () => {
    it("should approve inspection successfully", async () => {
      // Arrange
      mockRequest.params = { id: "1" };

      const existingInspection = {
        id: 1,
        inspectionNumber: "QC-2024-001",
        status: "Pending",
        overall_result: null,
      };

      const approvedInspection = {
        ...existingInspection,
        status: "Passed",
        overallResult: "Pass",
        completionDate: expect.any(Date),
      };

      const mockRepo = {
        findOne: jest.fn().mockResolvedValue(existingInspection),
        save: jest.fn().mockResolvedValue(approvedInspection),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.approveInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "Passed",
          overallResult: "Pass",
        })
      );
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        message: "Inspection approved",
        data: approvedInspection,
      });
    });
  });

  describe("rejectInspection", () => {
    it("should reject inspection successfully", async () => {
      // Arrange
      mockRequest.params = { id: "1" };

      const existingInspection = {
        id: 1,
        inspectionNumber: "QC-2024-001",
        status: "Pending",
      };

      const rejectedInspection = {
        ...existingInspection,
        status: "Failed",
        overallResult: "Fail",
        completionDate: expect.any(Date),
      };

      const mockRepo = {
        findOne: jest.fn().mockResolvedValue(existingInspection),
        save: jest.fn().mockResolvedValue(rejectedInspection),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.rejectInspection(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "Failed",
        })
      );
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        message: "Inspection rejected",
        data: rejectedInspection,
      });
    });
  });

  describe("getInspectionSummary", () => {
    it("should return inspection summary statistics", async () => {
      // Arrange
      const mockInspections = [
        { id: 1, status: "Passed" },
        { id: 2, status: "Passed" },
        { id: 3, status: "Failed" },
        { id: 4, status: "Pending" },
        { id: 5, status: "In Progress" },
      ];

      const mockRepo = {
        find: jest.fn().mockResolvedValue(mockInspections),
        count: jest.fn().mockResolvedValue(5),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.getInspectionSummary(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        data: expect.objectContaining({
          total: 5,
          passed: 2,
          failed: 1,
          pending: 1,
          inProgress: 1,
          passRate: 40, // 2/5 * 100
        }),
      });
    });
  });

  describe("getInspectionsByPurchaseOrder", () => {
    it("should return inspections for a purchase order", async () => {
      // Arrange
      mockRequest.params = { poId: "123" };

      const mockInspections = [
        {
          id: 1,
          inspectionNumber: "QC-2024-001",
          relatedPurchaseOrderId: 123,
        },
        {
          id: 2,
          inspectionNumber: "QC-2024-002",
          relatedPurchaseOrderId: 123,
        },
      ];

      const mockRepo = {
        find: jest.fn().mockResolvedValue(mockInspections),
      };

      (AppDataSource.getRepository as jest.Mock).mockReturnValue(mockRepo);

      // Act
      await qualityController.getInspectionsByPurchaseOrder(
        mockRequest as Request,
        mockResponse as Response
      );

      // Assert
      expect(mockRepo.find).toHaveBeenCalledWith({
        where: { relatedPurchaseOrderId: 123 },
        relations: expect.any(Array),
        order: { createdAt: "DESC" },
      });
      expect(mockJson).toHaveBeenCalledWith({
        success: true,
        data: mockInspections,
      });
    });
  });
});

