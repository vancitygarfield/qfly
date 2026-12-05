"""Generate the Velostation models, posters, and detail images.

Run in Blender background mode with --python, followed by -- and an output directory.
Append --details-only to render close-ups from the same geometry without replacing the model files.
"""

from math import cos, pi, radians, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def color(value):
    def linear(byte):
        channel = byte / 255
        return channel / 12.92 if channel < .04045 else ((channel + .055) / 1.055) ** 2.4

    return tuple(linear(int(value[i:i + 2], 16)) for i in (0, 2, 4)) + (1,)


def material(name, hex_value, roughness=.54, metallic=0):
    paint = bpy.data.materials.new(name)
    paint.diffuse_color = color(hex_value)
    paint.use_nodes = True
    surface = paint.node_tree.nodes.get("Principled BSDF")
    surface.inputs["Base Color"].default_value = paint.diffuse_color
    surface.inputs["Roughness"].default_value = roughness
    surface.inputs["Metallic"].default_value = metallic
    return paint


def finish(obj, paint, smooth=True):
    obj.data.materials.append(paint)
    if smooth and obj.type == "MESH":
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj


def rod(start, end, radius, paint, *, other=None, sides=12):
    direction = Vector(end) - Vector(start)
    middle = (Vector(start) + Vector(end)) / 2
    if other is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=direction.length, location=middle)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=radius, radius2=other, depth=direction.length, location=middle)
    part = bpy.context.object
    part.rotation_mode = "QUATERNION"
    part.rotation_quaternion = direction.to_track_quat("Z", "Y")
    return finish(part, paint)


def pipe(points, radius, paint, *, resolution=8):
    profile = bpy.data.curves.new("Tube", "CURVE")
    profile.dimensions = "3D"
    profile.resolution_u = resolution
    profile.bevel_depth = radius
    profile.bevel_resolution = 2
    profile.use_fill_caps = True
    spline = profile.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for node, point in zip(spline.bezier_points, points):
        node.co = point
        node.handle_left_type = node.handle_right_type = "AUTO"
    tube = bpy.data.objects.new("Tube", profile)
    bpy.context.collection.objects.link(tube)
    return finish(tube, paint)


def box(location, dimensions, paint, bevel=.01, *, rotate=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    part = bpy.context.object
    part.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    part.rotation_euler[1] = rotate
    modifier = part.modifiers.new("Rounded edges", "BEVEL")
    modifier.width = bevel
    modifier.segments = 3
    finish(part, paint, smooth=False)
    part.modifiers.new("Corner normals", "WEIGHTED_NORMAL")
    return part


def ring(center, radius, depth, half_width, paint, *, start=0, angle=tau, segments=80, sides=10):
    closed = abs(angle - tau) < .001
    if not closed:
        segments += 1
    vertices = []
    for index in range(segments):
        a = start + angle * index / (segments if closed else segments - 1)
        for section in range(sides):
            b = tau * section / sides
            radial = radius + depth * cos(b)
            vertices.append((center[0] + radial * cos(a), center[1] + half_width * sin(b), center[2] + radial * sin(a)))
    faces = [
        (i * sides + j, i * sides + (j + 1) % sides, ((i + 1) % segments) * sides + (j + 1) % sides,
         ((i + 1) % segments) * sides + j)
        for i in range(segments if closed else segments - 1) for j in range(sides)
    ]
    if not closed:
        faces.extend([tuple(reversed(range(sides))), tuple((segments - 1) * sides + j for j in range(sides))])
    mesh = bpy.data.meshes.new("Turned part")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Turned part", mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, paint)


def wheel(x, z, electric, parts):
    center = (x, 0, z)
    finish_radius = .334 if electric else .337
    tire_depth = .026 if electric else .023
    tire_width = .031 if electric else .026
    ring(center, finish_radius, tire_depth, tire_width, parts["rubber"], segments=96, sides=13)
    ring(center, .315, .013, .019, parts["rim"], segments=84)
    for side in (-1, 1):
        ring((x, side * (tire_width - .005), z), .333, .003, .0014, parts["sidewall"], segments=84, sides=5)
        ring((x, side * .0175, z), .309, .003, .0015, parts["machined"], segments=80, sides=5)
    rod((x, -.062, z), (x, .062, z), .018, parts["hub"], sides=18)
    for side in (-1, 1):
        rod((x, side * .033, z), (x, side * .040, z), .028, parts["hub"], sides=18)
        rod((x, side * .056, z), (x, side * .067, z), .012, parts["machined"], sides=12)
        for index in range(16):
            a = tau * index / 16 + (0 if side > 0 else pi / 16)
            flange = a + (.23 if index % 2 else -.23)
            rod((x + .024 * cos(flange), side * .037, z + .024 * sin(flange)),
                (x + .307 * cos(a), side * .007, z + .307 * sin(a)), .00125, parts["spoke"], sides=5)
    if electric:
        ring((x, -.055, z), .064, .010, .002, parts["machined"], segments=36, sides=4)
        rod((x, -.053, z), (x, -.057, z), .037, parts["hub"], sides=18)
        for index in range(8):
            a = tau * index / 8
            rod((x + .028 * cos(a), -.056, z + .028 * sin(a)),
                (x + .060 * cos(a + .18), -.056, z + .060 * sin(a + .18)), .0032, parts["machined"], sides=6)
        box((x + .053, -.053, z + .040), (.036, .027, .024), parts["hub"], .005, rotate=-.6)
    else:
        angle = .38 if x > 0 else pi + .36
        box((x + .265 * cos(angle), -.006, z + .265 * sin(angle)),
            (.049, .015, .011), parts["reflector"], .003, rotate=-angle - pi / 2)


def frame(electric, parts, back, front, center):
    paint = parts["paint"]
    seat = (-.177, 0, .827)
    collar = (-.205, 0, .895)
    head_low, head_top = (.405, 0, .725), (.365, 0, .884)
    rod(center, collar, .025 if electric else .022, paint, sides=22)
    rod(head_low, head_top, .033 if electric else .027, paint, sides=22)
    if electric:
        pipe([center, (.10, 0, .438), (.253, 0, .588), head_low], .047, paint)
        pipe([seat, (.04, 0, .8), (.23, 0, .818), (.372, 0, .852)], .028, paint)
        box((.21, -.000, .565), (.297, .102, .078), parts["hub"], .014, rotate=-.81)
        box((.207, -.052, .562), (.22, .003, .041), parts["trim"], .004, rotate=-.81)
        rod((center[0], -.073, center[2]), (center[0], .073, center[2]), .072, parts["hub"], sides=24)
    else:
        pipe([head_low, (.312, 0, .584), (.187, 0, .468), (.086, 0, .371), center], .024, paint)
        pipe([(.396, 0, .766), (.273, 0, .617), (.121, 0, .547), (-.073, 0, .617)], .019, paint)
    for side in (-1, 1):
        y = side
        pipe([(back[0], y * .054, back[2]), (-.34, y * .044, .346), (center[0], y * .030, center[2])],
             .015 if electric else .011, paint)
        pipe([(back[0], y * .052, back[2]), (-.397, y * .049, .55), (seat[0], y * .018, seat[2] - .079)],
             .012 if electric else .010, paint)
        fork_top = (.421, y * .053, .728)
        fork_end = (front[0], y * .050, front[2])
        pipe([fork_top, (.47, y * .055, .606), (.52, y * .052, .470), fork_end],
             .019 if electric else .014, paint if not electric else parts["hub"])
        if electric:
            rod(fork_top, (.473, y * .053, .590), .014, parts["machined"], sides=16)
    rod((.427, -.065, .721), (.427, .065, .721), .025, parts["hub"] if electric else paint)
    rod(collar, (-.229, 0, .989), .014, parts["machined"], sides=18)
    rod((-.217, 0, .916), (-.211, 0, .891), .027, parts["hub"], sides=18)
    return head_top


def saddle(electric, parts):
    # A wider rear, two rails and an exposed seatpost give the right silhouette from all sides.
    behind, middle, nose = -.337, -.238, -.112
    shell = parts["saddle"]
    shapes = [(-.357, .046, .028, 1.007), (behind, .093, .039, 1.012), (-.284, .083, .039, 1.014),
              (middle, .053, .032, 1.006), (-.161, .036, .029, .998), (nose, .024, .022, 1.002), (-.099, .011, .013, 1.004)]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=30, ring_count=16, location=(-.258, 0, 1.001))
    body = bpy.context.object
    body.scale = (.112, .087 if not electric else .073, .022)
    finish(body, shell)
    # The loft narrows into the front instead of reading as a simple ellipsoid.
    vertices = []
    for x, width, height, z in shapes:
        for section in range(14):
            t = tau * section / 14
            vertices.append((x, width * sin(t) * (.86 if electric else 1), z + height * .56 * cos(t)))
    faces = [(i * 14 + j, (i + 1) * 14 + j, (i + 1) * 14 + (j + 1) % 14, i * 14 + (j + 1) % 14)
             for i in range(len(shapes) - 1) for j in range(14)]
    faces.extend([tuple(range(14)), tuple((len(shapes) - 1) * 14 + n for n in reversed(range(14)))])
    mesh = bpy.data.meshes.new("Saddle shell")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Saddle shell", mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, shell)
    for side in (-1, 1):
        pipe([(behind, side * .038, .993), (-.281, side * .033, .963), (-.208, side * .026, .964),
              (-.152, side * .023, .99)], .0042, parts["machined"])


def cockpit(head, electric, parts):
    stem = (.359, 0, .967 if electric else .994)
    bar = (.46, 0, .982 if electric else 1.016)
    rod(head, stem, .015, parts["hub"] if electric else parts["machined"])
    rod(stem, bar, .019, parts["hub"])
    rod((bar[0], -.035, bar[2]), (bar[0], .035, bar[2]), .018, parts["hub"], sides=16)
    for side in (-1, 1):
        x = .411 if electric else .359
        grip_z = 1.009 if electric else 1.052
        pipe([bar, (.458, side * .117, bar[2] - .005), (.446, side * .190, grip_z - .005), (x, side * .329, grip_z)],
             .011, parts["hub"] if electric else parts["machined"])
        rod((x + .046, side * .239, grip_z - .003), (x - .001, side * .329, grip_z), .019, parts["grip"], sides=16)
        rod((x - .001, side * .329, grip_z), (x - .005, side * .335, grip_z), .017, parts["hub"])
        pipe([(x + .063, side * .222, grip_z), (x + .087, side * .265, grip_z - .016),
              (x + .074, side * .307, grip_z - .016)], .0048, parts["machined"])
        pipe([(x + .061, side * .216, grip_z - .007), (.469, side * .143, .915),
              (.456, side * .069, .803), (.490, side * .059, .657)], .0029, parts["hub"])
    box((.469, 0, .813), (.035, .045, .029), parts["hub"], .006, rotate=.10)
    box((.488, 0, .815), (.006, .036, .022), parts["glass"], .003, rotate=.10)
    if electric:
        box((.417, 0, bar[2] + .024), (.060, .064, .012), parts["hub"], .006, rotate=-.21)
        box((.418, 0, bar[2] + .031), (.050, .050, .003), parts["screen"], .004, rotate=-.21)
        display_markings((.418, 0, bar[2] + .031), parts["screen_ink"], -.21)


def display_markings(center, ink, tilt):
    vertices, faces = [], []

    def segment(x, y, length, width):
        base, height = len(vertices), .0016
        for px, py in ((x - length / 2, y - width / 2), (x + length / 2, y - width / 2),
                       (x + length / 2, y + width / 2), (x - length / 2, y + width / 2)):
            vertices.append((center[0] + px * cos(tilt) + height * sin(tilt), center[1] + py,
                             center[2] - px * sin(tilt) + height * cos(tilt)))
        faces.append((base, base + 1, base + 2, base + 3))

    for x in (-.015, .006):
        segment(x, 0, .0023, .0105)
    for y in (-.006, .006):
        segment(-.0045, y, .019, .0026)
    for y in (-.007, .007):
        segment(.015, y, .006, .0011)
    for x in (.012, .018):
        segment(x, 0, .0011, .013)
    segment(.015, .008, .0031, .0013)
    for y in (-.0036, 0, .0036):
        segment(.015, y, .0031, .0017)
    mesh = bpy.data.meshes.new("LCD markings")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    markings = bpy.data.objects.new("LCD markings", mesh)
    bpy.context.collection.objects.link(markings)
    finish(markings, ink, smooth=False)


def pedals(back, center, parts):
    crank_x, _, crank_z = center
    parts_y = .078
    rod((crank_x, -parts_y, crank_z), (crank_x, parts_y, crank_z), .012, parts["machined"])
    ring((crank_x, parts_y, crank_z), .073, .008, .004, parts["hub"], segments=38, sides=6)
    for n in range(5):
        a = tau * n / 5
        rod((crank_x, parts_y, crank_z), (crank_x + .067 * cos(a), parts_y, crank_z + .067 * sin(a)),
            .007, parts["hub"])
    ring((back[0], .060, back[2]), .039, .006, .004, parts["hub"], segments=32, sides=6)
    for side in (-1, 1):
        pivot = (crank_x + side * .104, side * .092, crank_z + side * .097)
        rod((crank_x, side * .080, crank_z), pivot, .012, parts["machined"], sides=12)
        box((pivot[0], side * .135, pivot[2]), (.070, .075, .014), parts["hub"], .005)
        box((pivot[0] + .035, side * .136, pivot[2]), (.003, .039, .006), parts["reflector"], .002)
    for side in (-1, 1):
        tail = Vector((back[0], .061, back[2] + side * .041))
        front = Vector((crank_x, .078, crank_z + side * .077))
        rod(tail, front, .006, parts["chain"], sides=7)
        for i in range(1, 40):
            point = tail.lerp(front, i / 40)
            rod((point.x, point.y - .006, point.z), (point.x, point.y + .006, point.z), .0034,
                parts["machined"], sides=6)


def accessories(back, front, parts, electric):
    for center in (back, front):
        start = radians(32 if center is front else 22)
        extent = radians(136 if center is front else 154)
        ring(center, .369 if electric else .367, .0035, .037 if electric else .031,
             parts["trim"] if electric else parts["paint"], start=start, angle=extent, segments=44, sides=9)
        for side in (-1, 1):
            a = start + (extent * (.86 if center is front else .16))
            rod((center[0], side * .044, center[2]),
                (center[0] + .367 * cos(a), side * .030, center[2] + .367 * sin(a)),
                .0039, parts["machined"], sides=7)
    if electric:
        box((-.828, 0, .638), (.028, .051, .020), parts["hub"], .004, rotate=.43)
        box((-.844, 0, .636), (.008, .036, .013), parts["tail"], .003, rotate=.43)
    else:
        for side in (-1, 1):
            pipe([(-.792, side * .102, .776), (-.703, side * .103, .797), (-.421, side * .088, .798),
                  (-.284, side * .053, .781)], .007, parts["machined"])
            rod((-.703, side * .092, .793), (back[0] - .019, side * .055, back[2] + .023),
                .006, parts["machined"], sides=9)
        for x in (-.751, -.684, -.614, -.545, -.476, -.406):
            rod((x, -.091, .797), (x, .091, .797), .005, parts["machined"], sides=8)
        box((-.799, 0, .765), (.028, .061, .037), parts["hub"], .006)
        box((-.815, 0, .765), (.007, .052, .024), parts["tail"], .004)


def combine_materials():
    groups = {}
    for obj in tuple(bpy.context.scene.objects):
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.convert(target="MESH")
        groups.setdefault(obj.data.materials[0].name, []).append(obj)
    for name, objects in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
        bpy.context.object.name = name


def point_at(obj, focus):
    obj.rotation_euler = (Vector(focus) - obj.location).to_track_quat("-Z", "Y").to_euler()


def light(location, power, size, hue):
    bpy.ops.object.light_add(type="AREA", location=location)
    lamp = bpy.context.object
    lamp.data.energy = power
    lamp.data.shape = "DISK"
    lamp.data.size = size
    lamp.data.color = color(hue)[:3]
    point_at(lamp, (0, 0, .49))


def posters(output, kind, electric, details_only):
    scene = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.008))
    finish(bpy.context.object, material("Studio floor", "c4d4ce" if electric else "d7d9c8"), smooth=False)
    bpy.ops.object.camera_add(location=(.90, -3.60, 1.34))
    scene.camera = bpy.context.object
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = 2.18
    point_at(scene.camera, (-.001, 0, .535))
    light((1.2, -2.3, 3.15), 410, 2.0, "fff1d8")
    light((-1.6, -1.2, 2.0), 185, 2.0, "f1f9ff")
    light((.15, 2.3, 3.1), 360, 1.5, "e9f4ff")
    scene.world = bpy.data.worlds.new("Studio ambient")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .32
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 22
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 880
    scene.render.resolution_y = 560
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 85
    if not details_only:
        scene.render.filepath = str(output / f"studio-bike-{kind}.webp")
        bpy.ops.render.render(write_still=True)

    closeups = [
        ("battery", (.203, -.02, .565), .68, (.48, -3, .74)),
        ("motor", (0, -.025, .358), .58, (.63, -3, .72)),
        ("display", (.421, 0, 1.013), .48, (-.76, -1.16, 1.88)),
    ] if electric else [
        ("frame", (.095, 0, .602), .97, (.55, -3, .64)),
        ("rack", (-.539, 0, .765), .72, (-.48, -2.6, 1.50)),
        ("brakes", (.414, -.252, 1.029), .54, (.36, -2.15, 1.27)),
    ]
    scene.render.resolution_x = 736
    scene.render.resolution_y = 468
    for part, target, scale, offset in closeups:
        scene.camera.location = Vector(target) + Vector(offset)
        scene.camera.data.ortho_scale = scale
        point_at(scene.camera, target)
        scene.render.filepath = str(output / f"studio-detail-{kind}-{part}.webp")
        bpy.ops.render.render(write_still=True)


def create(output, kind, details_only):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    electric = kind == "electric"
    parts = {
        "paint": material("Enamel", "447173" if electric else "60754a", .3, .22),
        "trim": material("Mudguard and trim", "39484b" if electric else "728460", .49, .13),
        "rubber": material("Tyre rubber", "222a2a", .84),
        "sidewall": material("Tyre lettering strip", "3b4240", .69),
        "rim": material("Anodised rims", "333d3b" if electric else "59615b", .4, .56),
        "machined": material("Brushed alloy", "a0ada4", .34, .72),
        "spoke": material("Steel spokes", "7b8983" if electric else "b3bcb0", .43, .64),
        "hub": material("Graphite components", "303838", .54, .18),
        "grip": material("Grips", "343b39" if electric else "795742", .74),
        "saddle": material("Saddle", "303736" if electric else "73513f", .55),
        "glass": material("Front light lens", "e5eadb", .24, .12),
        "tail": material("Rear light lens", "a74e36", .36),
        "chain": material("Drive chain", "59625b", .48, .46),
        "reflector": material("Amber reflector", "d99548", .33, .13),
        "screen": material("Display lens", "83a9a0", .37, .04),
        "screen_ink": material("LCD markings", "243e36", .52),
    }
    back, front = (-.554, 0, .361), (.564, 0, .361)
    center = (-.004, 0, .352)
    for axle in (back, front):
        wheel(axle[0], axle[2], electric, parts)
    head = frame(electric, parts, back, front, center)
    saddle(electric, parts)
    cockpit(head, electric, parts)
    pedals(back, center, parts)
    accessories(back, front, parts, electric)
    combine_materials()
    if not details_only:
        bpy.ops.export_scene.gltf(filepath=str(output / f"studio-bike-{kind}.glb"), export_format="GLB",
                                  export_apply=True, export_cameras=False, export_lights=False)
    posters(output, kind, electric, details_only)


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1:]
    target = Path(arguments[0]).resolve()
    target.mkdir(parents=True, exist_ok=True)
    for bike in ("city", "electric"):
        create(target, bike, "--details-only" in arguments[1:])
