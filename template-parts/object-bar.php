<?php
$post_id = $args['post_id'] ?? 0;
$post    = get_post($post_id);
if (!$post) return;

$options   = sufo_get_object_options($post_id);
$colors    = $options['colors'] ?? [];
$finishes  = $options['finishes'] ?? [];
$sides     = $options['sides'] ?? [];
$delivery  = $options['delivery'] ?? [];
$price     = sufo_get_price($post_id);

$field_labels = sufo_object_field_labels();

// without the 3D section there is nothing to configure first, so the bar sells straight away
$has_configurator = str_contains($post->post_content, 'section--configurator');

$modal = get_posts(['post_type' => 'sufo_modal', 'post_status' => 'publish', 'numberposts' => 1])[0] ?? null;

$language_links = sufo_language_links();
?>
<?php echo sufo_product_schema_json_ld($post_id); ?>
<?php // starts as name + Configure; "is-configured" (set once they choose something) adds the rest ?>
<div class="island object-bar scheme-glass<?php echo $has_configurator ? '' : ' is-configured'; ?>" data-object-bar data-base-price="<?php echo esc_attr($price); ?>">
    <?php // the configurator draws a small copy of the sign in here ?>
    <button type="button" class="object-bar__sign" data-edit-design aria-label="<?php echo esc_attr(sufo_pll__('Configure your sign')); ?>" title="<?php echo esc_attr(sufo_pll__('Configure your sign')); ?>"></button>

    <span class="object-bar__name label"><?php echo esc_html($post->post_title); ?></span>

    <span class="object-bar__total"><span data-price-value>€<?php echo esc_html(sufo_format_price($price)); ?></span> <span class="object-bar__vat"><?php echo esc_html(sufo_pll__('excl. VAT')); ?></span></span>

    <button type="button" class="object-bar__edit button btn--highlight" data-edit-design>
        <span class="object-bar__when-new"><?php echo esc_html(sufo_pll__('Configure')); ?></span>
        <span class="object-bar__when-configured"><?php echo esc_html(sufo_pll__('Edit')); ?></span>
    </button>

    <?php // never shown: holds what was chosen. The configurator's buttons click these, and the price follows ?>
    <div class="object-bar__options" hidden>
        <?php
        echo sufo_render_customise_group($field_labels['colors'], $colors, true, 'colors');
        echo sufo_render_customise_group($field_labels['finishes'], $finishes, false, 'finishes');
        echo sufo_render_customise_group($field_labels['sides'], $sides, false, 'sides', !empty($finishes[0]['hide_sides']));
        echo sufo_render_customise_group($field_labels['delivery'], $delivery, false, 'delivery');
        ?>
    </div>

    <?php // multipart + id: the configurator's logo upload lives elsewhere on the page and joins this form ?>
    <form class="object-bar__checkout" id="sufo-checkout-form" method="post" enctype="multipart/form-data" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" data-checkout-form>
        <input type="hidden" name="action" value="sufo_checkout">
        <input type="hidden" name="post_id" value="<?php echo esc_attr($post_id); ?>">
        <?php wp_nonce_field('sufo_checkout_' . $post_id, 'sufo_checkout_nonce'); ?>
        <?php if (function_exists('pll_current_language')): ?>
        <input type="hidden" name="sufo_lang" value="<?php echo esc_attr(pll_current_language()); ?>">
        <?php endif; ?>
        <?php foreach (array_keys($options) as $option_key): ?>
        <input type="hidden" name="options[<?php echo esc_attr($option_key); ?>]" value="0" data-checkout-option="<?php echo esc_attr($option_key); ?>">
        <?php endforeach; ?>
        <?php if (sufo_is_available($post_id)): ?>
        <button type="submit" class="object-bar__price button btn--highlight"><?php echo esc_html(sufo_pll__('Buy')); ?></button>
        <?php else: ?>
        <button type="button" class="object-bar__price button btn--highlight" disabled><?php echo esc_html(sufo_pll__('Unavailable')); ?></button>
        <?php endif; ?>
    </form>
</div>

<nav class="bottom-nav">

    <?php if (count($language_links) > 1): ?>
    <div class="island nav-highlight language-switch scheme-glass" aria-label="<?php echo esc_attr(sufo_pll__('Languages')); ?>">
        <ul class="nav-menu"><?php echo sufo_language_menu_items($language_links); ?></ul>
    </div>
    <?php endif; ?>

    <div class="bottom-nav__menu island nav-highlight menu--popover scheme-glass" data-menu="navigation">

        <?php if (count($language_links) > 1): ?>
        <ul class="nav-menu language-switch" aria-label="<?php echo esc_attr(sufo_pll__('Languages')); ?>"><?php echo sufo_language_menu_items($language_links); ?></ul>
        <?php endif; ?>

        <button type="button" class="menu__toggle button" aria-expanded="false" aria-haspopup="dialog" aria-label="Open menu">
            <?php echo sufo_render_icon('menu'); ?>
        </button>

        <div class="menu__flyout">
            <?php if ($modal): ?>
            <div class="island modal-card">
                <?php if (has_post_thumbnail($modal)): ?>
                <img class="modal-card__image" src="<?php echo esc_url(get_the_post_thumbnail_url($modal, 'thumbnail')); ?>" alt="">
                <?php endif; ?>
                <div class="modal-card__body">
                    <h6 class="modal-card__title"><?php echo esc_html(get_the_title($modal)); ?></h6>
                    <h6 class="modal-card__description"><?php echo esc_html(wp_strip_all_tags($modal->post_content)); ?></h6>
                </div>
            </div>
            <?php endif; ?>

            <div class="island menu__panel" hidden>
                <div class="menu__nav">
                    <?php
                    wp_nav_menu([
                        'theme_location' => 'primary',
                        'container'      => false,
                        'menu_class'     => 'nav-menu',
                        'depth'          => 1,
                        'fallback_cb'    => false,
                    ]);
                    ?>
                </div>
            </div>
        </div>
    </div>

</nav>

<div class="menu-backdrop" data-menu-backdrop></div>
