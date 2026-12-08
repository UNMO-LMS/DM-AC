import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Blog } from "../entity/Blog";
import * as fs from "fs";
import * as path from "path";
import { getUploadsRoot } from "../utils/uploadsPath";

export const blogController = {
  // Public: List published blogs
  async listPublished(req: Request, res: Response) {
    try {
      const blogRepo = AppDataSource.getRepository(Blog);
      const blogs = await blogRepo.find({
        where: { isPublished: true },
        order: { createdAt: "DESC" },
      });
      return res.json({ success: true, data: blogs });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Public: Get blog by slug
  async getBySlug(req: Request, res: Response) {
    try {
      const { slug } = req.params;
      const blogRepo = AppDataSource.getRepository(Blog);
      const blog = await blogRepo.findOne({
        where: { slug, isPublished: true },
      });
      if (!blog) {
        return res.status(404).json({ success: false, message: "Blog post not found" });
      }
      return res.json({ success: true, data: blog });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Admin: List all blogs (for the portal)
  async adminList(req: Request, res: Response) {
    try {
      const blogRepo = AppDataSource.getRepository(Blog);
      const blogs = await blogRepo.find({
        order: { createdAt: "DESC" },
      });
      return res.json({ success: true, data: blogs });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Admin: Create blog
  async adminCreate(req: Request, res: Response) {
    try {
      const body = req.body;
      const blogRepo = AppDataSource.getRepository(Blog);

      const blog = blogRepo.create({
        title: body.title,
        content: body.content,
        excerpt: body.excerpt,
        slug: body.slug,
        featuredImage: body.featuredImage,
        images: body.images || [],
        category: body.category,
        tags: body.tags || [],
        metaTitle: body.metaTitle,
        metaDescription: body.metaDescription,
        isPublished: body.isPublished ?? false,
      });

      await blogRepo.save(blog);
      return res.json({ success: true, data: blog });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Admin: Update blog
  async adminUpdate(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const body = req.body;
      const blogRepo = AppDataSource.getRepository(Blog);

      const blog = await blogRepo.findOne({ where: { id } });
      if (!blog) {
        return res.status(404).json({ success: false, message: "Blog not found" });
      }

      blogRepo.merge(blog, {
        title: body.title ?? blog.title,
        content: body.content ?? blog.content,
        excerpt: body.excerpt ?? blog.excerpt,
        slug: body.slug ?? blog.slug,
        featuredImage: body.featuredImage ?? blog.featuredImage,
        images: body.images ?? blog.images,
        category: body.category ?? blog.category,
        tags: body.tags ?? blog.tags,
        metaTitle: body.metaTitle ?? blog.metaTitle,
        metaDescription: body.metaDescription ?? blog.metaDescription,
        isPublished: body.isPublished ?? blog.isPublished,
      });

      await blogRepo.save(blog);
      return res.json({ success: true, data: blog });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Admin: Delete blog
  async adminDelete(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const blogRepo = AppDataSource.getRepository(Blog);
      const blog = await blogRepo.findOne({ where: { id } });
      if (!blog) {
        return res.status(404).json({ success: false, message: "Blog not found" });
      }
      await blogRepo.remove(blog);
      return res.json({ success: true, message: "Blog deleted" });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Admin: Upload Media
  async uploadMedia(req: Request, res: Response) {
    try {
      const { base64, name } = req.body;
      if (!base64) {
        return res.status(400).json({ success: false, message: "No base64 data" });
      }

      const base64Data = base64.split(",")[1] || base64;
      const buffer = Buffer.from(base64Data, 'base64');
      
      const fileName = `${Date.now()}-${name || "upload.jpg"}`.replace(/[^a-zA-Z0-9.-]/g, "_");
      const uploadsDir = getUploadsRoot();
      const filePath = path.join(uploadsDir, fileName);
      
      // Ensure uploads directory exists
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      await fs.promises.writeFile(filePath, buffer);
      
      return res.json({ 
        success: true, 
        source_url: `/uploads/${fileName}`,
        url: `/uploads/${fileName}`,
        filePath: `/uploads/${fileName}`
      });
    } catch (err: any) {
      console.error("Upload error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },
};
