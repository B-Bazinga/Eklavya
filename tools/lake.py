"""Turns the painted lake into the picture that the dither shader prints: red is the painting, green says where the peacock is. Run: python tools/lake.py"""
from PIL import Image, ImageDraw, ImageFilter

SIZE = (2688, 1512)
light = Image.open("design/assets/raw/lake-tones-1.jpg").convert("L").resize(SIZE, Image.LANCZOS)
light = light.filter(ImageFilter.UnsharpMask(radius=3, percent=80, threshold=0)).point(lambda v: 255 if v > 246 else v)

# Around the peacock, on a sheet 1400 wide.
BIRD = [(1118, 356), (1142, 360), (1142, 380), (1130, 393), (1131, 424), (1165, 422), (1205, 442), (1238, 478), (1272, 522), (1318, 572), (1364, 606), (1350, 622), (1342, 646), (1285, 645), (1244, 628), (1212, 596), (1190, 556), (1182, 502), (1150, 500), (1122, 482), (1103, 450), (1097, 418), (1102, 394), (1092, 388), (1106, 372), (1120, 374)]
k = SIZE[0] / 1400
bird = Image.new("L", SIZE, 0)
ImageDraw.Draw(bird).polygon([(x * k, y * k) for x, y in BIRD], fill=255)
bird = bird.filter(ImageFilter.GaussianBlur(5))
Image.merge("RGB", (light, bird, Image.new("L", SIZE, 0))).save("apps/studio/public/ink/lake-tones.webp", quality=82, method=6)
