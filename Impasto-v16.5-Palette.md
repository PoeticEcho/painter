# Impasto v16.5 · 내 물감판

## 직접 해 보기

노랑, 파랑, 마젠타를 한 방울씩 짠 뒤 물감째 쓰기를 누릅니다. 오른쪽의 🎨 물감판을 열고 두 점 찍기를 선택합니다. 노란 물감과 마젠타가 겹쳐 주황이 된 곳, 파란 물감 끝을 차례로 찍습니다. 색 이름과 시험 획을 확인하고 **붓에 묻혀 그리기**를 누릅니다. 지금까지 그린 그림은 그대로 남습니다.

[도구함](qa/hub165.png) · [내 물감판](qa/tray165.png) · [두 지점 선택](qa/pick165.png) · [그림에 적용한 결과](qa/paint165.png)

## 아이가 보는 색 이름

- CSS Color Module Level 4의 불투명 색 이름 가운데 RGB가 같은 항목은 하나로 묶어 139가지 기준색을 얻었습니다. 여기에 작업실 물감과 기본 팔레트의 색을 더했습니다. 한국어 이름은 이 앱에서 붙인 별칭입니다.
- 입력한 색이 기준색과 다르면 CIEDE2000 색차가 가장 작은 이름을 표시합니다. 비슷한 두 색의 이름이 같을 수 있습니다. 실제 RGB, 물감 배합, 채점값은 이름에 맞춰 바꾸지 않습니다.
- 배합은 안료 전체의 평균적인 색을 나타냅니다. 직접 찍은 두 색은 각 지점의 안료를 읽습니다. 빛의 반사와 그림자는 포함하지 않습니다. 두 색의 이름은 각각 표시합니다. 사용자가 입력한 물감 카드 제목도 유지합니다.
- [원본 색상표](https://www.w3.org/TR/css-color-4/#named-colors) · [W3C 이용 조건](https://www.w3.org/copyright/software-license-2023/)

This software includes material derived from CSS Color Module Level 4, §6.1, https://www.w3.org/TR/css-color-4/#named-colors. Copyright © 2026 World Wide Web Consortium. https://www.w3.org/copyright/software-license-2023/. Changes include resolving named colors to sRGB, grouping aliases, adding Korean display names and extending the palette with studio colors. Provided as is, without warranty. Retain the notices when redistributing.

## 무엇이 어디까지 남나요?

작업실에서는 최근 물감판 한 장의 안료 분포를 메모리에 두고, 브라우저 저장소를 쓸 수 있으면 같은 브라우저에 저장합니다. 조색 화면을 닫거나 다른 화면으로 옮길 때 저장을 시도합니다. 중요한 그림과 배합은 파일로도 보관하세요. 브라우저나 HTML 경로가 달라지면 기존 저장소가 보이지 않을 수 있습니다.

카드와 작품에는 배합, 매질, 붓 설정과 이미 찍은 두 색이 남습니다. 카드마다 물감판 표면을 저장하지 않습니다. 저장한 표면이 없는 다색 배합은 안료별로 다시 펼칩니다. 독립 퀴즈 HTML의 물감판 표면은 해당 실행 중에만 유지됩니다.

## 새 작품

[첫 선택](qa/first390.png) → [버리기 확인](qa/second390.png). 같은 위치의 버튼을 두 번 누르면 새 그림이 열립니다. 첫 번째 누름만으로 삭제되지 않습니다. 보관한 작품과 저장한 파일은 남습니다.

## 확인 범위


- [웹 묶음](qa/web.log)에서 113개, [단일 HTML](qa/offline.log)에서 45개 검사를 통과했습니다. 저장과 복원, 붓 적용, 일반 채색과 두 색 바꿔 찍기, 그림을 버리지 않고 돌아가기, 보관한 그림 유지가 포함됩니다.
- WebKitGTK에서 작업실과 독립 퀴즈의 7개 화면을 각각 22가지 크기로 검사했습니다. [308개 화면 측정 결과](qa/layout-v16.5.csv)에서 검사한 요소의 잘림과 화면 넘침이 없었습니다. [새 작품 확인 버튼](qa/discard-v16.5.csv)은 빈 종이, 만다라 이어 그리기, 만다라 설정 변경, 스타샤워의 4개 흐름을 8가지 크기로 확인했습니다. 두 단계의 버튼 좌표와 크기가 모두 같았습니다.
- 같은 브라우저에서 작업실을 다시 불러오고 물감판을 열어 세 안료의 배치를 확인했습니다. 주황과 파랑을 순서대로 찍은 뒤 유화 젤 2방울, 붓 90%로 고정·기울기·회전 세 가지 모의 펜 입력을 그렸습니다.

## 남은 확인

실제 iPad와 Apple Pencil의 기울기·회전 지원, Android 저사양 기기의 발열과 긴 작업, 설치형 웹앱의 이전 캐시에서 업데이트하는 과정은 별도 확인이 필요합니다. 다음 사용성 확인에서는 아이가 색 이름을 이해하는지, 실수로 버리기 버튼을 연속으로 누르는 경우가 있는지도 살펴보세요.
