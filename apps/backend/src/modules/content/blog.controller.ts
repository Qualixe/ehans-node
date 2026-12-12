import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type {
  AdminBlogPost,
  AdminUser,
  BlogCard,
  CommentsPage,
  PublicBlogPost,
} from '@ehans/shared';
import type { Request } from 'express';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { MAX_PRODUCT_IMAGE_BYTES, type UploadedImage } from '../uploads/uploads.service.js';
import { BlogService } from './blog.service.js';
import {
  BlogCommentDto,
  BlogIdParamDto,
  BlogImageUrlDto,
  BlogPostDto,
  BlogSlugParamDto,
  CommentApproveDto,
  CommentsQueryDto,
} from './dto/blog.dto.js';

// a little over the limit so the uploader answers with its own message
const coverUpload = FileInterceptor('coverImage', {
  limits: { fileSize: MAX_PRODUCT_IMAGE_BYTES + 1, files: 1 },
});

const bodyImageUpload = FileInterceptor('image', {
  limits: { fileSize: MAX_PRODUCT_IMAGE_BYTES + 1, files: 1 },
});

@ApiTags('content: blog')
@Controller()
export class BlogController {
  constructor(private readonly blog: BlogService) {}

  // ---------------------------------------------------------------- public

  @Get('blog')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Published articles, newest first' })
  @ApiOkResponse({ description: 'BlogCard[]' })
  cards(): Promise<BlogCard[]> {
    return this.blog.cards();
  }

  @Get('blog/:slug')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ description: 'PublicBlogPost (approved comments only)' })
  post(@Param() { slug }: BlogSlugParamDto): Promise<PublicBlogPost> {
    return this.blog.post(slug);
  }

  @Post('blog/:slug/comments')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Saved; shown once staff approve it' })
  @ApiOperation({ summary: 'Comment on an article (3 per 10 minutes per network)' })
  async comment(
    @Param() { slug }: BlogSlugParamDto,
    @Body() body: BlogCommentDto,
    @Req() req: Request,
  ): Promise<void> {
    await this.blog.addComment(slug, body, req.ip);
  }

  // ---------------------------------------------------------------- admin: posts

  @Get('admin/blog-posts')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'AdminBlogPost[] (drafts first)' })
  list(): Promise<AdminBlogPost[]> {
    return this.blog.list();
  }

  @Get('admin/blog-posts/products')
  @AdminOnly('content')
  @ApiOperation({ summary: 'Products for "used in this article"' })
  products() {
    return this.blog.products();
  }

  @Post('admin/blog-posts/images')
  @AdminOnly('content')
  @UseInterceptors(bodyImageUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a picture to place inside an article (4 MB)' })
  @ApiOkResponse({ description: '{ path, width, height }' })
  image(@UploadedFile() image?: UploadedImage) {
    return this.blog.storeImage(image);
  }

  @Post('admin/blog-posts/images/from-url')
  @AdminOnly('content')
  @ApiOperation({
    summary: 'Copy a picture from a public https link (pasted from Google Docs or a website)',
  })
  @ApiOkResponse({ description: '{ path, width, height }' })
  imageFromUrl(@Body() { url }: BlogImageUrlDto) {
    return this.blog.copyImage(url);
  }

  @Get('admin/blog-posts/:id')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'AdminBlogPost' })
  get(@Param() { id }: BlogIdParamDto): Promise<AdminBlogPost> {
    return this.blog.get(id);
  }

  @Post('admin/blog-posts')
  @AdminOnly('content')
  @UseInterceptors(coverUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ description: 'AdminBlogPost' })
  create(
    @Body() body: BlogPostDto,
    @CurrentAdmin() admin: AdminUser,
    @UploadedFile() image?: UploadedImage,
  ): Promise<AdminBlogPost> {
    return this.blog.create(body, image, admin);
  }

  @Put('admin/blog-posts/:id')
  @AdminOnly('content')
  @UseInterceptors(coverUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ description: 'AdminBlogPost' })
  update(
    @Param() { id }: BlogIdParamDto,
    @Body() body: BlogPostDto,
    @CurrentAdmin() admin: AdminUser,
    @UploadedFile() image?: UploadedImage,
  ): Promise<AdminBlogPost> {
    return this.blog.update(id, body, image, admin);
  }

  @Delete('admin/blog-posts/:id')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(@Param() { id }: BlogIdParamDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.blog.remove(id, admin);
  }

  // ---------------------------------------------------------------- admin: comments

  @Get('admin/blog-comments')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'CommentsPage' })
  comments(@Query() q: CommentsQueryDto): Promise<CommentsPage> {
    return this.blog.comments(q.filter ?? 'pending', q.page ?? 1);
  }

  @Patch('admin/blog-comments/:id')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Approve (show) or hide a comment' })
  async approve(
    @Param() { id }: BlogIdParamDto,
    @Body() body: CommentApproveDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.blog.setApproved(id, body.approved, admin);
  }

  @Delete('admin/blog-comments/:id')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async removeComment(
    @Param() { id }: BlogIdParamDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.blog.removeComment(id, admin);
  }
}
