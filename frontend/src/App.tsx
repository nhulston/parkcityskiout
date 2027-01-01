import { Route, Routes, useLocation } from "react-router-dom";

import { SiteLayout } from "./components/SiteLayout";
import { AdminPage } from "./pages/AdminPage";
import { BlogIndexPage } from "./pages/BlogIndexPage";
import { BlogPostPage } from "./pages/BlogPostPage";
import { FaqPage } from "./pages/FaqPage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import type { BlogPost } from "./types";

export interface InitialBlogData {
  path: string;
  post?: BlogPost;
  posts?: BlogPost[];
  notFound?: boolean;
}

export default function App({ initialBlogData }: { initialBlogData?: InitialBlogData }) {
  const { pathname } = useLocation();
  const data = initialBlogData?.path === pathname ? initialBlogData : undefined;
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/blog" element={<BlogIndexPage initialPosts={data?.posts} />} />
        <Route
          path="/blog/:slug"
          element={data?.notFound
            ? <NotFoundPage />
            : <BlogPostPage key={pathname} initialPost={data?.post} />}
        />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/admin" element={<AdminPage />} />
    </Routes>
  );
}
