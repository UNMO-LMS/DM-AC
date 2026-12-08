async function initBlogList() {
    const grid = document.getElementById('blog-grid');
    if (!grid) return;

    try {
        const response = await fetch('/api/blogs');
        const result = await response.json();

        const postsWrapper = document.getElementById('blog-posts-wrapper');
        const emptyState = document.getElementById('blog-empty-state');

        if (result.success && result.data && result.data.length > 0) {
            if (postsWrapper) postsWrapper.style.display = 'block';
            if (emptyState) emptyState.style.display = 'none';

            const blogs = result.data;
            const recentPost = blogs[0];
            const otherBlogs = blogs.slice(1);

            // 1. Render Recent Post
            const recentContainer = document.getElementById('recent-post-container');
            if (recentContainer && recentPost) {
                const dateStr = new Date(recentPost.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                recentContainer.innerHTML = `
                    <div class="recent-post-image-wrapper animate-on-scroll">
                        ${recentPost.featuredImage ? `<img src="${recentPost.featuredImage}" alt="${recentPost.title}">` : '<div style="width:100%; height:100%; background:#eee;"></div>'}
                    </div>
                    <div class="recent-post-content animate-on-scroll">
                        <h2>${recentPost.title}</h2>
                        <p>${recentPost.excerpt || recentPost.content.substring(0, 200).replace(/<[^>]*>?/gm, '') + '...'}</p>
                        <div class="recent-post-date">${dateStr}</div>
                    </div>
                `;
            }

            // 2. Render Other Blogs
            window.allOtherBlogs = otherBlogs;
            window.currentBlogPage = 1;
            window.BLOGS_PER_PAGE = 6;
            
            window.renderBlogGrid = function(page) {
                const grid = document.getElementById('blog-grid');
                if (!grid) return;
                
                const start = (page - 1) * window.BLOGS_PER_PAGE;
                const end = start + window.BLOGS_PER_PAGE;
                const currentBlogs = window.allOtherBlogs.slice(start, end);
                
                if (currentBlogs.length > 0) {
                    grid.innerHTML = currentBlogs.map(blog => {
                        const dateStr = new Date(blog.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                        return `
                        <article class="blog-card animate-on-scroll animate-in" style="border-radius: 12px; opacity: 1; transform: translateY(0);">
                            ${blog.featuredImage ? `
                                <div class="blog-card-image-wrapper" style="height: 200px; border-radius: 12px 12px 0 0;">
                                    <img src="${blog.featuredImage}" alt="${blog.title}" class="blog-card-image">
                                </div>
                            ` : ''}
                            <div class="blog-card-content" style="padding: 1.5rem; display: flex; flex-direction: column; flex-grow: 1;">
                                <h2 class="blog-card-title" style="font-size: 1.2rem; margin-bottom: 0.8rem;">${blog.title}</h2>
                                <p class="blog-card-excerpt" style="font-size: 0.9rem; color: #555; margin-bottom: 1.5rem; flex-grow: 1;">${blog.excerpt || blog.content.substring(0, 120).replace(/<[^>]*>?/gm, '') + '...'}</p>
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: auto;">
                                    <a href="/blog/${blog.slug}" style="background-color: #a00000; color: #fff; padding: 0.4rem 1.2rem; border-radius: 999px; text-decoration: none; font-size: 0.85rem; font-weight: 600; display: inline-flex; align-items: center; gap: 0.4rem;">
                                        Read More <i class="fas fa-location-arrow" style="transform: rotate(45deg); font-size: 0.75rem;"></i>
                                    </a>
                                    <div style="font-size: 0.75rem; color: #888; font-weight: 600;">${dateStr}</div>
                                </div>
                            </div>
                        </article>
                        `;
                    }).join('');
                } else {
                    grid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: #888;">No other blogs found.</p>';
                }

                renderPaginationControls();
            };

            window.renderPaginationControls = function() {
                const container = document.getElementById('blog-pagination');
                if (!container) return;
                
                const totalPages = Math.ceil(window.allOtherBlogs.length / window.BLOGS_PER_PAGE);
                if (totalPages <= 1) {
                    container.innerHTML = '';
                    return;
                }
                
                let html = `<button class="page-btn" onclick="changeBlogPage(${window.currentBlogPage - 1})" ${window.currentBlogPage === 1 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}><i class="fas fa-chevron-left"></i></button>`;
                
                for (let i = 1; i <= totalPages; i++) {
                    if (i === window.currentBlogPage) {
                        html += `<button class="page-btn active" style="background-color: #a00000; color: white; border: none;">${i}</button>`;
                    } else if (i === 1 || i === totalPages || (i >= window.currentBlogPage - 1 && i <= window.currentBlogPage + 1)) {
                        html += `<button class="page-btn" onclick="changeBlogPage(${i})">${i}</button>`;
                    } else if (i === window.currentBlogPage - 2 || i === window.currentBlogPage + 2) {
                        html += `<span class="page-dots" style="display: flex; align-items: center; justify-content: center; width: 36px; color: #888;">...</span>`;
                    }
                }
                
                html += `<button class="page-btn" onclick="changeBlogPage(${window.currentBlogPage + 1})" ${window.currentBlogPage === totalPages ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}><i class="fas fa-chevron-right"></i></button>`;
                
                container.innerHTML = html;
            };

            window.changeBlogPage = function(page) {
                const totalPages = Math.ceil(window.allOtherBlogs.length / window.BLOGS_PER_PAGE);
                if (page < 1 || page > totalPages) return;
                window.currentBlogPage = page;
                window.renderBlogGrid(page);
                const recentContainer = document.getElementById('recent-post-container');
                if (recentContainer) {
                    recentContainer.scrollIntoView({ behavior: 'smooth' });
                }
            };

            // Initial render
            window.renderBlogGrid(1);
        } else {
            if (postsWrapper) postsWrapper.style.display = 'none';
            if (emptyState) emptyState.style.display = 'block';
        }
    } catch (error) {
        console.error('Error fetching blogs:', error);
        const postsWrapper = document.getElementById('blog-posts-wrapper');
        const emptyState = document.getElementById('blog-empty-state');
        if (postsWrapper) postsWrapper.style.display = 'none';
        if (emptyState) {
            emptyState.innerHTML = `
                <i class="fas fa-exclamation-circle fa-4x" style="color: #a00000; margin-bottom: 1.5rem;"></i>
                <h3 style="font-size: 1.8rem; font-weight: 700; margin-bottom: 0.5rem; color: #111;">Failed to load blogs</h3>
                <p style="color: #666; font-size: 1rem; max-width: 400px; margin: 0 auto;">Please check your connection and try again later.</p>
            `;
            emptyState.style.display = 'block';
        }
    } finally {
        // Always re-initialize scroll animations, even on error or empty state,
        // so that static elements like the hero image can animate in.
        if (typeof initScrollAnimations === 'function') {
            initScrollAnimations();
        } else {
            document.querySelectorAll('.animate-on-scroll').forEach(el => el.classList.add('animate-in'));
        }
    }
}

async function initBlogPost() {
    const container = document.getElementById('post-container');
    if (!container) return;

    // Extract slug from URL: /blog/slug-name
    const pathParts = window.location.pathname.split('/');
    const slug = pathParts[pathParts.length - 1];

    if (!slug) {
        window.location.href = '/blog';
        return;
    }

    try {
        const response = await fetch(`/api/blogs/${slug}`);
        const result = await response.json();

        if (result.success && result.data) {
            const blog = result.data;
            document.title = `${blog.title} | AMPRACORE`;

            const wordsPerMinute = 200;
            const wordCount = blog.content.replace(/<[^>]*>?/gm, '').split(/\s+/).length;
            const readingTime = Math.ceil(wordCount / wordsPerMinute);

            container.innerHTML = `
                <header class="post-header">
                    <a href="/blog" class="back-to-blog"><i class="fas fa-arrow-left"></i> Back to Blog</a>
                    <div class="post-meta">
                        <span class="post-date">${new Date(blog.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                        <span class="post-read-time"><i class="far fa-clock"></i> ${readingTime} min read</span>
                    </div>
                    <h1 class="post-title">${blog.title}</h1>
                </header>

                ${blog.featuredImage ? `
                    <div class="post-featured-image-wrapper">
                        <img src="${blog.featuredImage}" alt="${blog.title}" class="post-featured-image">
                    </div>
                ` : ''}

                <div class="post-content">
                    ${blog.content}
                </div>

                ${(blog.images && Array.isArray(blog.images) && blog.images.length > 0) ? `
                    <div class="post-gallery" style="max-width: 1000px; margin: 6rem auto 4rem;">
                        <h2 style="text-align: center; font-weight: 900; font-size: 2.5rem; margin-bottom: 3rem; font-family: 'Poppins', sans-serif;">Media Collection</h2>
                        <div class="post-gallery-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 2rem;">
                            ${blog.images.map(img => `
                                <div class="gallery-item animate-on-scroll" style="aspect-ratio: 1; overflow: hidden; border-radius: 2rem; border: 4px solid #fff; shadow: 0 10px 30px rgba(0,0,0,0.1); background: #f8fafc;">
                                    <img src="${img}" alt="" style="width: 100%; height: 100%; object-fit: cover; transition: transform 0.5s ease;" onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform='scale(1)'">
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                <div style="max-width: 760px; margin: 0 auto 10rem; border-top: 1px solid #eee; padding-top: 3rem; text-align: center;">
                    <h3 style="margin-bottom: 1.5rem; font-weight: 700;">Enjoyed this article?</h3>
                    <div style="display: flex; justify-content: center; gap: 1rem;">
                        <a href="#" class="btn btn-outline-light" style="padding: 0.6rem 1.2rem; font-size: 0.9rem;"><i class="fab fa-twitter"></i> Share</a>
                        <a href="#" class="btn btn-outline-light" style="padding: 0.6rem 1.2rem; font-size: 0.9rem;"><i class="fab fa-linkedin"></i> Share</a>
                    </div>
                </div>
            `;

            // Trigger animation
            container.classList.add('animate-in');
        } else {
            container.innerHTML = `
                <div style="text-align: center; padding: 10rem 0;">
                    <h1>Post Not Found</h1>
                    <p>The article you're looking for doesn't exist or has been removed.</p>
                    <a href="/blog" class="btn btn-primary" style="display: inline-block; margin-top: 2rem;">Back to Blog</a>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error fetching blog post:', error);
        container.innerHTML = '<p style="text-align: center; padding: 10rem 0; color: #a00000;">Failed to load article. Please try again later.</p>';
    }
}

// Global helper for scroll animations if not already present
function initScrollAnimations() {
    const animatedElements = document.querySelectorAll('.animate-on-scroll');

    if (!('IntersectionObserver' in window)) {
        animatedElements.forEach((el) => el.classList.add('animate-in'));
        return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('animate-in');
                obs.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });

    animatedElements.forEach((el) => observer.observe(el));
}
