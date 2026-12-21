from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "images"
SCALE = 3
SIZE = 1024
CANVAS = SIZE * SCALE

PETROL = (18, 59, 58, 255)
IVORY = (247, 246, 239, 255)
MINT = (191, 228, 215, 255)
AMBER = (217, 154, 59, 255)
CLEAR = (0, 0, 0, 0)


def box(values):
    return tuple(int(value * SCALE) for value in values)


def draw_symbol(image, monochrome=False):
    draw = ImageDraw.Draw(image)
    main = IVORY if not monochrome else (255, 255, 255, 255)
    accent = MINT if not monochrome else (255, 255, 255, 255)
    lamp = AMBER if not monochrome else (255, 255, 255, 255)

    # Wheels sit under the body so only their lower arcs are visible.
    for center_x in (352, 672):
        draw.ellipse(box((center_x - 72, 588, center_x + 72, 732)), fill=PETROL if not monochrome else CLEAR)
        draw.ellipse(box((center_x - 34, 626, center_x + 34, 694)), fill=accent)

    # Compact-car body and roof use a sturdy silhouette with generous launcher-safe margins.
    draw.rounded_rectangle(box((215, 444, 809, 690)), radius=105 * SCALE, fill=main)
    draw.polygon([tuple(int(v * SCALE) for v in point) for point in [
        (314, 470), (365, 356), (416, 302), (608, 302), (660, 356), (711, 470),
    ]], fill=main)

    # Windshield and roof glass remain open against the app's dark signature field.
    glass = PETROL if not monochrome else CLEAR
    draw.polygon([tuple(int(v * SCALE) for v in point) for point in [
        (378, 438), (423, 359), (452, 333), (572, 333), (602, 359), (647, 438),
    ]], fill=glass)

    # Headlamps and a short grille make the front-facing car recognizable at small sizes.
    draw.rounded_rectangle(box((266, 515, 350, 562)), radius=18 * SCALE, fill=lamp)
    draw.rounded_rectangle(box((674, 515, 758, 562)), radius=18 * SCALE, fill=lamp)
    draw.rounded_rectangle(box((424, 596, 600, 642)), radius=17 * SCALE, fill=glass)
    if not monochrome:
        for x in (458, 512, 566):
            draw.rounded_rectangle(box((x, 605, x + 12, 633)), radius=6 * SCALE, fill=accent)

    # A single road/check gesture below the car signals service completed and care taken.
    points = [(391, 759), (474, 838), (646, 682)]
    scaled_points = [(int(x * SCALE), int(y * SCALE)) for x, y in points]
    width = 46 * SCALE
    draw.line(scaled_points, fill=accent, width=width, joint="curve")
    radius = width // 2
    for x, y in scaled_points:
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=accent)

    return image


def downsample(image, size):
    return image.resize((size, size), Image.Resampling.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    mark = draw_symbol(Image.new("RGBA", (CANVAS, CANVAS), CLEAR))
    mark_1024 = downsample(mark, 1024)

    icon = Image.new("RGBA", (CANVAS, CANVAS), PETROL)
    icon.alpha_composite(mark)
    icon_1024 = downsample(icon, 1024)

    mono = draw_symbol(Image.new("RGBA", (CANVAS, CANVAS), CLEAR), monochrome=True)

    mark_1024.save(OUT / "brand-mark.png", optimize=True)
    icon_1024.save(OUT / "icon.png", optimize=True)
    mark_1024.save(OUT / "splash-icon.png", optimize=True)
    downsample(mark, 512).save(OUT / "android-icon-foreground.png", optimize=True)
    Image.new("RGBA", (512, 512), PETROL).save(OUT / "android-icon-background.png", optimize=True)
    downsample(mono, 432).save(OUT / "android-icon-monochrome.png", optimize=True)
    downsample(icon, 48).save(OUT / "favicon.png", optimize=True)


if __name__ == "__main__":
    main()
