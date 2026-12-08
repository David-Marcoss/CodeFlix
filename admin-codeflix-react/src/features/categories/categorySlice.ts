import { apiSlice } from "../api/apiSlice";
import type {
  Category,
  CategoryList,
  CreateCategory,
  GetCategoryById,
  UpdateCategory,
} from "../../shared/types/category";
import type { SearchParams } from "../../shared/types/searchParams";

const formatSearchParams = (params: SearchParams) => {
  const { page, perPage, search } = params;
  const searchParams = new URLSearchParams();

  searchParams.append("per_page", perPage?.toString() ?? "10");
  searchParams.append("page", page?.toString() ?? "1");
  searchParams.append("filter", search ?? "");

  return searchParams.toString();
};

const deleteCategoryQueryMutation = (category: { category_id: string }) => {
  return {
    url: `${route}/${category.category_id}`,
    method: "DELETE",
  };
};

const getCategoriesQuery = (params: SearchParams) => {
  return {
    url: `${route}?${formatSearchParams(params)}`,
    method: "GET",
  };
};

const getCategoryByIdQuery = (id: string) => {
  return {
    url: `${route}/${id}`,
    method: "GET",
  };
};

const createCategoriesQuery = (data: CreateCategory) => {
  return {
    url: route,
    method: "POST",
    body: data,
  };
};

const updateCategoriesQuery = (data: UpdateCategory) => {
  const { category_id, ...rest } = data;
  return {
    url: `${route}/${category_id}`,
    method: "PATCH",
    body: rest,
  };
};

const route = "/categories";
const categoryApiSlice = apiSlice.injectEndpoints({
  endpoints: ({ query, mutation }) => ({
    createCategory: mutation<Category, CreateCategory>({
      query: createCategoriesQuery,
      invalidatesTags: ["Categories"],
    }),
    updateCategory: mutation<Category, UpdateCategory>({
      query: updateCategoriesQuery,
      invalidatesTags: ["Categories"],
    }),
    getCategoryById: query<GetCategoryById, string>({
      query: getCategoryByIdQuery,
      providesTags: ["Categories"],
    }),
    getCategories: query<CategoryList, SearchParams>({
      query: getCategoriesQuery,
      providesTags: ["Categories"],
    }),
    deleteCategory: mutation<void, { category_id: string }>({
      query: deleteCategoryQueryMutation,
      invalidatesTags: ["Categories"],
    }),
  }),
});

export const {
  useGetCategoriesQuery,
  useDeleteCategoryMutation,
  useCreateCategoryMutation,
  useGetCategoryByIdQuery,
  useUpdateCategoryMutation,
} = categoryApiSlice;
