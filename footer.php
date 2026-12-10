        <?php // the tagline ends .page-wrap rather than starting the footer, so the Buy bar can rest beside it ?>
        <div class="footer-cta scheme-black">
            <?php if (has_nav_menu('tagline')) : ?>
                <span aria-label="Tagline">
                    <?php
                    wp_nav_menu([
                        'theme_location' => 'tagline',
                        'container'      => false,
                        'depth'          => 1,
                        'fallback_cb'    => false,
                    ]);
                    ?>
                </span>
            <?php endif; ?>
        </div>

        <?php if (!empty($args['object_id'])) : ?>
            <?php get_template_part('template-parts/object-bar', null, ['post_id' => $args['object_id']]); ?>
        <?php endif; ?>

    </div><!-- .page-wrap -->

<div class="glassy" style="position:fixed;left:0;bottom:0;right:0;height:5px;z-index:8675309"></div>
<footer class="footer scheme-black">
    <div class="footer-container">

        <div class="footer-top">
            <div class="footer__nav">
                <div class="footer__col" aria-label="Studio">
                    <h4 class="footer__label"><?php echo esc_html(sufo_pll__('Studio')); ?></h4>
                    <?php
                    wp_nav_menu([
                        'theme_location' => 'studio',
                        'container'      => false,
                        'menu_class'     => 'footer__menu',
                        'depth'          => 1,
                        'fallback_cb'    => false,
                    ]);
                    ?>
                </div>

                <div class="footer__col" aria-label="Contact">
                    <h4 class="footer__label"><?php echo esc_html(sufo_pll__('Contact')); ?></h4>
                    <?php
                    wp_nav_menu([
                        'theme_location' => 'contact',
                        'container'      => false,
                        'menu_class'     => 'footer__menu',
                        'depth'          => 1,
                        'fallback_cb'    => false,
                    ]);
                    ?>
                </div>

                <div class="footer__col" aria-label="Ask AI">
                    <h4 class="footer__label"><?php echo esc_html(sufo_pll__('Ask AI')); ?></h4>
                    <?php
                    wp_nav_menu([
                        'theme_location' => 'askai',
                        'container'      => false,
                        'menu_class'     => 'footer__menu',
                        'depth'          => 1,
                        'fallback_cb'    => false,
                    ]);
                    ?>
                </div>

                <div class="footer__col footer__col--newsletter" aria-label="Newsletter'">
                    <h4 class="footer__label"><?php echo esc_html(sufo_pll__('Newsletter')); ?></h4>
                    <p class="footer__label"><?php echo esc_html(sufo_pll__('Sign up and get the latest news and insights.')); ?></p>
                    <div class="footer__newsletter">
                        <?php echo do_shortcode('[mailerlite_form form_id="4"]'); ?>
                    </div>
                    <label class="footer__consent">
                        <input type="checkbox" required>
                        <span><?php echo esc_html(sufo_pll__('By completing and sending this form you accept our privacy statement.')); ?></span>
                    </label>
                </div>
            </div>


        </div>


        <div class="footer-bottom">
            <span class="footer__logo"><?php echo file_get_contents(get_template_directory() . '/assets/svg/logo.svg'); ?></span>
            
            <?php
            wp_nav_menu([
                'theme_location' => 'footer',
                'container'      => false,
                'menu_class'     => 'footer__legal',
                'depth'          => 1,
                'fallback_cb'    => false,
            ]);
            ?>
        </div>

    </div>
</footer>

<?php echo sufo_organization_schema_json_ld(); ?>
<?php wp_footer(); ?>
</body>

</html>
