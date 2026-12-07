import axios from "axios"
import { File as NodeFile } from "node:buffer"
import {
  getAccessToken,
  getAuthSession,
  logoutSession,
} from "../../shared/auth/authService"
import { uploadVideoService } from "./uploadService"

jest.mock("axios", () => ({
  __esModule: true,
  default: { patch: jest.fn() },
  isAxiosError: () => true,
}))
jest.mock("../../shared/auth/authService", () => ({
  getAccessToken: jest.fn(),
  getAuthSession: jest.fn(),
  logoutSession: jest.fn(),
}))

const params = () => ({
  id: "upload",
  videoId: "video-id",
  field: "thumbnail",
  file: new NodeFile(["image"], "image.png", {
    type: "image/png",
  }) as unknown as File,
  signal: new AbortController().signal,
  onUploadProgress: jest.fn(),
})

test("envia Bearer no upload e preserva arquivo e cancelamento", async () => {
  jest.mocked(getAccessToken).mockResolvedValueOnce("access-token")
  jest.mocked(axios.patch).mockResolvedValueOnce({ data: {} })
  const upload = params()
  await uploadVideoService(upload)
  const [, body, options] = jest.mocked(axios.patch).mock.calls[0]
  expect(options).toMatchObject({
    headers: { Authorization: "Bearer access-token" },
    signal: upload.signal,
  })
  expect((body as FormData).get("thumbnail")).toBe(upload.file)
})

test("impede upload sem sessão", async () => {
  jest.mocked(getAccessToken).mockResolvedValueOnce(undefined)
  await expect(uploadVideoService(params())).rejects.toThrow("Sessão expirada")
  expect(axios.patch).not.toHaveBeenCalled()
})

test.each([401, 403])("trata resposta HTTP %s no upload", async status => {
  jest.mocked(getAccessToken).mockResolvedValueOnce("access-token")
  jest
    .mocked(getAuthSession)
    .mockReturnValue({ token: "access-token" } as ReturnType<
      typeof getAuthSession
    >)
  jest.mocked(axios.patch).mockRejectedValueOnce({ response: { status } })
  await expect(uploadVideoService(params())).rejects.toMatchObject({
    response: { status },
  })
  expect(logoutSession).toHaveBeenCalledTimes(status === 401 ? 1 : 0)
})
