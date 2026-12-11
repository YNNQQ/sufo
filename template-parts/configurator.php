<?php
// 3D sign configurator, shown inside any block with the class "section--configurator".
// Same two columns as a "section--50": controls on the left, the sign on the right.
// $args: post_id, intro (that block's own rendered content), cards (any card
// blocks inside it: the artwork help, behind a question mark on the preview).
$post_id = (int) ($args['post_id'] ?? 0);
$intro   = $args['intro'] ?? '';
$cards   = $args['cards'] ?? '';

$options      = sufo_get_object_options($post_id);
$field_labels = sufo_object_field_labels();
$max_mb       = (int) floor(sufo_artwork_max_bytes() / MB_IN_BYTES);
// whether the finish it starts on takes no artwork (Blank); the script takes over from there
$blank        = !empty($options['finishes'][0]['hide_sides']);

$config = [
    // same order as the object bar, so an option index means the same in both
    'colors' => array_map(function ($color) {
        $image_id = (int) ($color['image_id'] ?? 0);

        return [
            'texture' => $image_id ? (string) wp_get_attachment_image_url($image_id, 'large') : '',
            'color'   => $color['color'] ?? '',
        ];
    }, array_values($options['colors'] ?? [])),
    'maxBytes' => sufo_artwork_max_bytes(),
    'text'     => [
        'placeholder' => sufo_pll__('Your logo'),
        'cornerSign'  => sufo_pll__('Configure your sign'),
        'errorType'   => sufo_pll__('Please choose a PNG, JPG or SVG file.'),
        'errorSize'   => sprintf(sufo_pll__('That file is larger than %s MB.'), $max_mb),
        'errorRead'   => sufo_pll__('We could not read that file.'),
        'blurry'      => sufo_pll__('Warning: this may print blurry. Make it smaller or upload a sharper image.'),
        'tooSmall'    => sufo_pll__('Warning: this may print blurry. Upload a sharper image.'),
    ],
];
?>
<div class="wp-block-columns configurator" data-configurator data-config="<?php echo esc_attr(wp_json_encode($config)); ?>">

    <div class="wp-block-column configurator__panel">
        <div class="configurator__intro"><?php echo $intro; ?></div>

        <div class="configurator__controls">
            <?php foreach (['colors', 'finishes', 'delivery', 'sides'] as $key): ?>
            <?php if (empty($options[$key])) continue; ?>
            <div class="configurator__group" data-config-group="<?php echo esc_attr($key); ?>"<?php echo $key === 'sides' && $blank ? ' hidden' : ''; ?>>
                <span class="configurator__label h5"><?php echo esc_html($field_labels[$key]); ?></span>
                <div class="configurator__options island nav-highlight"><?php echo sufo_render_configurator_options($key, $options[$key]); ?></div>
            </div>
            <?php endforeach; ?>

            <div class="configurator__group configurator__group--logo"<?php echo $blank ? ' hidden' : ''; ?>>
                <span class="configurator__label h5"><?php echo esc_html(sufo_pll__('Your logo')); ?></span>

                <div class="configurator__uploads">
                    <?php foreach (['front' => 'Front', 'back' => 'Back'] as $side => $side_label): ?>
                    <div class="configurator__upload card card--padded" data-upload="<?php echo esc_attr($side); ?>"<?php echo $side === 'back' ? ' hidden' : ''; ?>>
                        <div class="configurator__file">
                            <label class="configurator__drop">
                                <input type="file" name="sufo_artwork_<?php echo esc_attr($side); ?>" form="sufo-checkout-form" accept=".png,.jpg,.jpeg,.svg">
                                <span class="configurator__drop-side h6" data-separate="<?php echo esc_attr(sufo_pll__($side_label)); ?>" data-shared="<?php echo esc_attr(sufo_pll__('Both sides')); ?>"><?php echo esc_html(sufo_pll__($side === 'front' ? 'Both sides' : $side_label)); ?></span>
                                <span class="configurator__drop-title" data-file-name data-empty="<?php echo esc_attr(sufo_pll__('Upload your logo')); ?>"><?php echo esc_html(sufo_pll__('Upload your logo')); ?></span>
                                <?php $hint = sprintf(sufo_pll__('PNG, JPG or SVG, max %s MB'), $max_mb); ?>
                                <span class="configurator__drop-hint h6" aria-live="polite" data-default="<?php echo esc_attr($hint); ?>"><?php echo esc_html($hint); ?></span>
                            </label>
                            <?php // beside the label rather than in it, so pressing it never opens the file picker ?>
                            <button type="button" class="configurator__remove" data-remove aria-label="<?php echo esc_attr(sufo_pll__('Remove')); ?>" title="<?php echo esc_attr(sufo_pll__('Remove')); ?>" hidden><?php echo sufo_render_icon('plus'); ?></button>
                        </div>
                        <label class="configurator__size">
                            <span class="h6" data-size-label data-empty="<?php echo esc_attr(sufo_pll__('Logo size')); ?>"><?php echo esc_html(sufo_pll__('Logo size')); ?></span>
                            <input type="range" min="20" max="100" value="70" aria-label="<?php echo esc_attr(sufo_pll__('Logo size')); ?>" disabled>
                        </label>
                        <input type="hidden" name="sufo_artwork_size_<?php echo esc_attr($side); ?>" form="sufo-checkout-form" data-size-value>
                        <input type="hidden" name="sufo_artwork_top_<?php echo esc_attr($side); ?>" form="sufo-checkout-form" data-top-value>
                        <input type="hidden" name="sufo_artwork_left_<?php echo esc_attr($side); ?>" form="sufo-checkout-form" data-left-value>
                        <input type="hidden" name="sufo_preview_<?php echo esc_attr($side); ?>" form="sufo-checkout-form" data-preview-value>
                        <input type="hidden" name="sufo_artwork_background_<?php echo esc_attr($side); ?>" form="sufo-checkout-form" data-background-value>
                        <label class="configurator__white h6" data-white hidden>
                            <input type="checkbox" checked>
                            <?php echo esc_html(sufo_pll__('Remove white background')); ?>
                        </label>
                    </div>
                    <?php endforeach; ?>
                </div>

                <p class="configurator__error h5" role="alert" hidden></p>
                <p class="configurator__note h6"><?php echo esc_html(sufo_pll__('Preview for illustration. We send you a proof before production.')); ?></p>
            </div>
        </div>

        <?php // shown instead of the controls in the specs view; edited in the object's Specs box ?>
        <div class="configurator__specs">
            <?php foreach (sufo_get_specs($post_id) as $spec): ?>
            <p class="h5"><?php echo esc_html($spec['label']); ?><br><mark style="background-color:transparent" class="has-inline-color has-cyan-bluish-gray-color"><?php echo esc_html($spec['value']); ?></mark></p>
            <?php endforeach; ?>
        </div>

        <?php echo sufo_render_buy_button($post_id, 'configurator__buy'); ?>
    </div>

    <div class="wp-block-column configurator__preview">
        <div class="configurator__stage">
            <canvas class="configurator__canvas" tabindex="0" role="img" aria-label="<?php echo esc_attr(sufo_pll__('3D preview of the sign. Use the left and right arrow keys to turn it. Move your logo with the up and down keys, or hold Shift and use left and right.')); ?>"></canvas>
            <div class="configurator__view configurator__options island nav-highlight">
                <button type="button" class="configurator__option button" data-view="design" aria-pressed="true"><span><?php echo esc_html(sufo_pll__('Design')); ?></span></button>
                <button type="button" class="configurator__option button" data-view="specs" aria-pressed="false"><span><?php echo esc_html(sufo_pll__('Specs')); ?></span></button>
            </div>
            <div class="configurator__hints">
                <span class="configurator__hint tag" data-move-hint hidden><?php echo esc_html(sufo_pll__('Drag your logo to move it')); ?></span>
                <span class="configurator__hint tag"><?php echo esc_html(sufo_pll__('Drag to rotate')); ?></span>
            </div>
            <?php if ($cards): ?>
            <div class="configurator__help" data-menu="help">
                <div class="island">
                    <button type="button" class="menu__toggle button" aria-expanded="false" aria-haspopup="dialog" aria-label="<?php echo esc_attr(sufo_pll__('Need help?')); ?>" title="<?php echo esc_attr(sufo_pll__('Need help?')); ?>">?</button>
                </div>
                <div class="island menu__panel" hidden><?php echo $cards; ?></div>
            </div>
            <?php endif; ?>
            <div class="configurator__fallback"><?php echo esc_html(sufo_pll__('The 3D preview is not available in this browser.')); ?></div>
        </div>
    </div>

</div>
