# 채널 주문 엑셀 통합 (Vue + SheetJS)

쿠팡, 네이버, 자사몰 등 채널별 주문 엑셀을 **표준 컬럼**으로 통합하는 웹 도구입니다.

## 기능

| 단계 | 설명 |
|------|------|
| 엑셀 업로드 | `.xlsx`, `.xls`, `.csv` 다중 업로드 (드래그 앤 드롭) |
| SheetJS 읽기 | 첫 번째 시트 → JSON 행 데이터 |
| 채널별 매핑 | 쿠팡/네이버/자사몰 프리셋 + 수동 조정 |
| 표준 변환 | 15개 표준 컬럼으로 정규화 |
| 미리보기 | 테이블로 변환 결과 확인 |
| 통합 다운로드 | 하나의 `.xlsx` 파일로 저장 |

## 표준 컬럼

채널, 판매일자, 주문번호, 상품코드, 상품명, 옵션명, 수량, 판매금액, 할인금액, 배송비, 수수료, 정산금액, 주문상태, 원본파일명, 비고

## 시작하기

**경로:** `바탕화면\esser dev\channel-order-normalizer`

### npm이 인식되지 않을 때

터미널/Cursor를 **완전히 종료 후 다시 열거나**, 아래 배치 파일을 더블클릭하세요.

- `install.bat` — 의존성 설치 (`npm install`)
- `dev.bat` — 개발 서버 실행 (`npm run dev`)

또는 PowerShell에서 Node 경로를 직접 넣어 실행:

```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
cd "$env:USERPROFILE\Desktop\esser dev\channel-order-normalizer"
npm install
npm run dev
```

브라우저에서 `http://localhost:5173` 접속.

## 빌드

```bash
npm run build
npm run preview
```

## 프로젝트 구조

```
src/
├── constants/standardColumns.js   # 표준 스키마
├── config/channelMappings.js      # 채널별 헤더 프리셋
├── utils/
│   ├── excelReader.js             # SheetJS 읽기
│   ├── excelExporter.js           # 통합 엑셀 다운로드
│   └── dataTransformer.js         # 표준 행 변환
└── components/
    ├── ExcelUpload.vue
    ├── ColumnMapping.vue
    └── DataPreview.vue
```

## 채널 매핑 커스터마이즈

`src/config/channelMappings.js`의 `CHANNEL_PRESETS`에 실제 사용하는 엑셀 헤더명을 추가하면 자동 매핑 정확도가 올라갑니다.
