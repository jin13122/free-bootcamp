/**
 * Vercel Serverless Function (/api/sheet)
 * 브라우저에 구글 웹앱 URL(SHEET_API_URL)을 노출하지 않고
 * 서버 내부에서 과정 목록 조회(GET) 및 지원/상담 접수(POST)를 중계합니다.
 */
export default async function handler(req, res) {
  const SHEET_API_URL = process.env.SHEET_API_URL;

  if (!SHEET_API_URL) {
    return res.status(500).json({
      status: "error",
      message: "서버 환경변수(SHEET_API_URL)가 설정되지 않았습니다."
    });
  }

  try {
    // 1. 과정 목록 조회 요청 (GET)
    if (req.method === "GET") {
      const response = await fetch(SHEET_API_URL, {
        method: "GET",
        redirect: "follow"
      });
      if (!response.ok) {
        throw new Error(`Google Apps Script 응답 오류: ${response.status}`);
      }
      const data = await response.json();

      // Vercel 엣지 캐싱(1분)으로 로딩 속도 향상
      res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
      return res.status(200).json(data);
    }

    // 2. 지원접수 및 상담신청 전송 요청 (POST)
    if (req.method === "POST") {
      let payload = {};
      if (typeof req.body === "string") {
        try {
          payload = JSON.parse(req.body);
        } catch (e) {
          payload = {};
        }
      } else {
        payload = req.body || {};
      }

      // Vercel 요청 헤더에서 실제 방문자 IP 추출 (Code.gs 스팸 5회 제한 연동용)
      const forwarded = req.headers["x-forwarded-for"];
      const clientIp = forwarded
        ? String(forwarded).split(",")[0].trim()
        : (req.socket?.remoteAddress || "unknown");

      const queryParams = new URLSearchParams({
        action: "apply",
        clientIp: clientIp,
        과정명: payload["과정명"] || "",
        이름: payload["이름"] || "",
        생년월일: payload["생년월일"] || "",
        연락처: payload["연락처"] || "",
        거주지역: payload["거주지역"] || "",
        최종학력전공: payload["최종학력전공"] || "",
        문의내용: payload["문의내용"] || "",
        유입경로: payload["유입경로"] || ""
      });

      const response = await fetch(`${SHEET_API_URL}?${queryParams.toString()}`, {
        method: "GET",
        redirect: "follow"
      });

      const resultText = await response.text();
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.status(200).send(resultText);
    }

    return res.status(405).json({ status: "error", message: "허용되지 않은 요청 방식입니다." });
  } catch (error) {
    console.error("Vercel /api/sheet 프록시 오류:", error);
    return res.status(500).json({
      status: "error",
      message: "서버 통신 중 오류가 발생했습니다.",
      detail: error.message
    });
  }
}
